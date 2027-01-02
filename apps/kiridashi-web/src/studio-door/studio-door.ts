import { FinishedStudio } from "@kiridashi/server/imagined-studio";
import {
  Array as Arr,
  Context,
  Effect,
  FileSystem,
  Latch,
  Layer,
  Option,
  Order,
  Path,
  Ref,
  String as Str,
  pipe,
} from "effect";
import type { PlatformError } from "effect";

/** @hime5 kiridashi-web.testing.studio-origin */
const STUDIO_ORIGIN = "http://127.0.0.1:4319";

/** @hime5 kiridashi-web.testing.commands-path */
const COMMANDS_PATH = "/api/commands";

const movedTo = (request: Request): Request => {
  const { pathname, search } = new URL(request.url);
  const moved = new Request(`${STUDIO_ORIGIN}${pathname}${search}`, request);
  moved.headers.set("host", new URL(STUDIO_ORIGIN).host);
  if (moved.headers.has("origin")) {
    moved.headers.set("origin", STUDIO_ORIGIN);
  }
  return moved;
};

const placesIn = Effect.fn(function* placesIn(root: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const blobs = path.join(root, "blobs");
  const files = yield* fs.readDirectory(blobs, { recursive: true });
  return yield* Effect.forEach(
    pipe(files, Arr.sortBy(Order.String)),
    (file) =>
      pipe(
        fs.stat(path.join(blobs, file)),
        Effect.map(({ ino }) => `${file} ${Option.getOrElse(ino, () => "")}`),
      ),
    { concurrency: "unbounded" },
  );
});

/** @hime5 kiridashi-web.testing.control-services */
type ControlServices = FileSystem.FileSystem | Path.Path;

/** @hime5 kiridashi-web.testing.controls */
type Controls = Readonly<
  Record<string, Effect.Effect<unknown, PlatformError.PlatformError, ControlServices>>
>;

/** @hime5 kiridashi-web.testing.open-door */
const openDoor = Effect.gen(function* openDoor() {
  const { root, handler } = yield* FinishedStudio;
  const context = yield* Effect.context<ControlServices>();
  const gate = yield* Latch.make(true);
  const streams = yield* Ref.make<readonly number[]>([]);
  const controls: Controls = {
    "/__studio/hold": gate.close,
    "/__studio/release": gate.open,
    "/__studio/streams": Ref.get(streams),
    "/__studio/places": placesIn(root),
  };
  const passed = Effect.fn(function* passed(request: Request) {
    const { pathname } = new URL(request.url);
    yield* Effect.when(gate.await, Effect.succeed(pathname === COMMANDS_PATH));
    const response = yield* Effect.promise(() => handler(movedTo(request)));
    const note = Ref.update(streams, Arr.append(response.status));
    const isStream = pipe(pathname, Str.endsWith("/stream"));
    yield* Effect.when(note, Effect.succeed(isStream));
    return response;
  });
  return (request: Request): Effect.Effect<Response> =>
    pipe(
      Option.fromNullishOr(controls[new URL(request.url).pathname]),
      Option.match({
        onNone: () => passed(request),
        onSome: (control) =>
          pipe(
            control,
            Effect.map((value) => Response.json(value)),
          ),
      }),
      Effect.orDie,
      Effect.provide(context),
    );
});

export class StudioDoor extends Context.Service<StudioDoor, Effect.Success<typeof openDoor>>()(
  "kiridashi-web/studio-door/studio-door/StudioDoor",
) {}

/**
 * @hime5 kiridashi-web.testing.studio-door-live
 * @stability experimental
 */
export const StudioDoorLive = Layer.effect(StudioDoor, openDoor);

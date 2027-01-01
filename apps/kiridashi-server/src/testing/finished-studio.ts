import { layer as NodeServicesLive } from "@effect/platform-node/NodeServices";
import { Context, Effect, FileSystem, Layer, Schema, pipe } from "effect";
import { FetchHttpClient } from "effect/http";

import { Orchestrator, Reslicer } from "#/pipeline/index.ts";

import { MOVIE } from "./imagined-movie.ts";
import { ImaginedServices, ORIGIN } from "./imagined-server.ts";
import { imaginedStorage, putMovie } from "./imagined-storage.ts";
import { studioHandler } from "./studio-handler.ts";
import { StudioSet } from "./studio-set.ts";

/** @hime5 kiridashi.testing.headers */
type Headers = Readonly<Record<string, string>>;

/** @hime5 kiridashi.testing.asked */
type Asked = Readonly<{ method?: string; body?: string; headers: Headers }>;

/** @hime5 kiridashi-server.testing.finished-studio.open-studio */
const openStudio = Effect.gen(function* openStudio_() {
  const fs = yield* FileSystem.FileSystem;
  const { movie } = yield* StudioSet;
  const root = yield* fs.makeTempDirectoryScoped();
  const sourcePath = `${root}/movies/imagined.mp4`;
  yield* fs.makeDirectory(`${root}/movies`);
  yield* fs.writeFile(sourcePath, movie);
  const storage = yield* imaginedStorage(root);
  const services = yield* pipe(
    ImaginedServices,
    Layer.provideMerge(FetchHttpClient.layer),
    Layer.build,
    Effect.provide(storage),
  );
  return { root, sourcePath, context: Context.mergeAll(storage, services) };
});

const jsonText = pipe(Schema.Unknown, Schema.fromJsonString, Schema.encodeEffect);

const finishMovie = Effect.fn(function* finishMovie(sourcePath: string) {
  const orchestrator = yield* Orchestrator;
  yield* putMovie(sourcePath);
  yield* orchestrator.start(MOVIE.videoId);
  yield* orchestrator.awaitIdle;
});

/** @hime5 kiridashi-server.testing.finished-studio.started */
const started = Effect.gen(function* started_() {
  const { root, sourcePath, context } = yield* openStudio;
  const handler = yield* pipe(studioHandler, Effect.provide(context));
  const reslicer = Context.get(context, Reslicer);
  yield* pipe(finishMovie(sourcePath), Effect.provide(context));
  const ask = (path: string, init: Asked): Effect.Effect<Response> =>
    Effect.promise(() =>
      handler(
        new Request(`${ORIGIN}${path}`, {
          ...init,
          headers: { host: "127.0.0.1:4319", ...init.headers },
        }),
      ),
    );
  const get = (path: string, headers: Headers = {}): Effect.Effect<Response> =>
    ask(path, { headers });
  const post = (path: string, body: unknown): Effect.Effect<Response> =>
    pipe(
      jsonText(body),
      Effect.orDie,
      Effect.flatMap((json) =>
        ask(path, {
          method: "POST",
          body: json,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
  return { root, handler, get, post, settled: reslicer.awaitIdle };
});

export class FinishedStudio extends Context.Service<
  FinishedStudio,
  Effect.Success<typeof started>
>()("kiridashi-server/testing/finished-studio/FinishedStudio") {}

/** @hime5 kiridashi.testing.start-timeout */
export const START_TIMEOUT = "1 minute";

/**
 * @hime5 kiridashi.testing.finished-studio-layer
 * @stability unstable
 */
export const FinishedStudioLive = pipe(
  Layer.effect(FinishedStudio, started),
  Layer.provideMerge(NodeServicesLive),
);

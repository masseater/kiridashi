import { layer as NodeServicesLive } from "@effect/platform-node/NodeServices";
import { FinishedStudioLive, StudioSet } from "@kiridashi/server/imagined-studio";
import { Effect, FileSystem, Layer, ManagedRuntime, Path, String as Str, pipe } from "effect";
import { toNodeHandler } from "srvx/node";
import { createBuilder } from "vite-plus";
import type { Connect, Plugin, ViteDevServer } from "vite-plus";

import { StudioDoor, StudioDoorLive } from "./studio-door.ts";
import { STUDIO_PAGE } from "./studio-page.ts";

/** @hime5 kiridashi-web.testing.studio-paths */
const STUDIO_PATHS = /^\/(?:api|assets|_otlp|__studio)\//u;

/** @hime5 kiridashi-web.testing.studio-props */
const studioProps = Effect.gen(function* studioProps() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = path.join(import.meta.dirname, "../..");
  const builder = yield* Effect.promise(() =>
    createBuilder({ root, mode: "production", logLevel: "silent" }),
  );
  yield* Effect.promise(() => builder.buildApp());
  const movie = yield* fs.readFile(path.join(import.meta.dirname, "movie.mp4"));
  const voice = yield* fs.readFile(path.join(import.meta.dirname, "voice.wav"));
  return { movie, voiceOf: (): Uint8Array => voice, webRoot: path.join(root, "dist/client") };
});

/** @hime5 kiridashi-web.testing.studio-live */
const StudioLive = pipe(
  FinishedStudioLive,
  Layer.provide(Layer.effect(StudioSet, studioProps)),
  Layer.provideMerge(NodeServicesLive),
);

type StackItem = Parameters<ViteDevServer["middlewares"]["stack"]["unshift"]>[number];

/** @hime5 kiridashi-web.testing.middleware */
type Middleware = Connect.NextHandleFunction;

/** @hime5 kiridashi-web.testing.door-runtime */
const doorRuntime = ManagedRuntime.make(pipe(StudioDoorLive, Layer.provideMerge(StudioLive)));

/** @hime5 kiridashi-web.testing.answer */
const answer = toNodeHandler((request) =>
  pipe(
    StudioDoor,
    Effect.flatMap((open) => open(request)),
    doorRuntime.runPromise,
  ),
);

const handle: Middleware = (request, response, next) => {
  const { url = "" } = request;
  if (STUDIO_PATHS.test(url) || pipe(url, Str.startsWith(STUDIO_PAGE))) {
    pipe(
      Effect.promise(() => Promise.resolve(answer(request, response))),
      Effect.runFork,
    );
    return;
  }
  next();
};

/** @stability experimental */
export const serveStudio = (): Plugin => ({
  name: "kiridashi:serve-studio",
  configureServer: ({ middlewares }): void => {
    const item: StackItem = { route: "", handle };
    middlewares.stack.unshift(item);
  },
  buildEnd: (): Promise<void> => doorRuntime.dispose(),
});

import { layer as NodeServicesLive } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Layer, ManagedRuntime, Path, pipe } from "effect";
import { FinishedStudioLive, StudioSet } from "kiridashi-server/testing";
import { toNodeHandler } from "srvx/node";
import { createBuilder } from "vite-plus";
import type { Connect, Plugin, ViteDevServer } from "vite-plus";

import { openDoor } from "./studio-door.ts";

/** @hime5 kiridashi-web.testing.studio-paths */
const STUDIO_PATHS = /^\/(?:api|assets|_otlp|__studio)\/|^\/\?studio/u;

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

const middlewareOf = (answer: (request: Request) => Promise<Response>): Middleware => {
  const handle = toNodeHandler(answer);
  return (request, response, next) => {
    if (STUDIO_PATHS.test(request.url ?? "")) {
      pipe(
        Effect.promise(() => Promise.resolve(handle(request, response))),
        Effect.runFork,
      );
      return;
    }
    next();
  };
};

/** @stability experimental */
export const serveStudio = (): Plugin => {
  const runtime = ManagedRuntime.make(StudioLive);
  const opened = pipe(openDoor, Effect.cached, Effect.runSync);
  const handle = middlewareOf((request) =>
    pipe(
      opened,
      Effect.flatMap((answer) => Effect.promise(() => answer(request))),
      runtime.runPromise,
    ),
  );
  return {
    name: "kiridashi:serve-studio",
    configureServer: ({ middlewares }): void => {
      const item: StackItem = { route: "", handle };
      middlewares.stack.unshift(item);
    },
    buildEnd: (): Promise<void> => runtime.dispose(),
  };
};

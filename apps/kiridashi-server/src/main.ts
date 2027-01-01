import { Console, Effect, Layer, Option, pipe } from "effect";
import { Command, Flag } from "effect/cli";

import { LOOPBACK } from "#/http/index.ts";
import { recover, sweepOrphansForever } from "#/pipeline/index.ts";

import { defaultDataDirectory, defaultWebRoot, defaultWorker } from "./studio-config.ts";
import { StudioPages } from "./studio-pages.ts";
import { StudioLive, StudioPlaces } from "./studio-server.ts";

/** @hime5 kiridashi.server.default-port */
const DEFAULT_PORT = 4319;

/** @hime5 kiridashi.server.background */
const Background = pipe(
  recover,
  Effect.andThen(sweepOrphansForever),
  Effect.forkScoped,
  Layer.effectDiscard,
);

/**
 * @hime5 kiridashi.server.command
 * @stability unstable
 */
export const command = Command.make(
  "kiridashi",
  {
    dataDir: pipe(
      Flag.Directory("data-dir"),
      Flag.withDescription("Folder that keeps the ledger and the clips."),
      Flag.optional,
    ),
    port: pipe(
      Flag.Int("port"),
      Flag.withDescription("Port that the studio listens on."),
      Flag.withDefault(DEFAULT_PORT),
    ),
    worker: pipe(
      Flag.File("worker"),
      Flag.withDescription("Path of the kiridashi-worker executable."),
      Flag.optional,
    ),
  },
  Effect.fn(function* serve({ dataDir, port, worker }) {
    const fallbackData = yield* defaultDataDirectory;
    const fallbackWorker = yield* defaultWorker;
    const webRoot = yield* defaultWebRoot;
    const places = Layer.succeed(StudioPlaces, {
      dataDirectory: pipe(
        dataDir,
        Option.getOrElse(() => fallbackData),
      ),
      workerPath: pipe(
        worker,
        Option.getOrElse(() => fallbackWorker),
      ),
      webRoot,
      port,
    });
    const studio = pipe(
      Layer.mergeAll(StudioPages, Background),
      Layer.provide(StudioLive),
      Layer.provide(places),
    );
    yield* Console.log(`http://${LOOPBACK}:${String(port)}`);
    return yield* Layer.launch(studio);
  }),
);

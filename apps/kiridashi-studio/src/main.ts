import { Studio, StudioPlaces, studioAddress } from "@kiridashi/server";
import { Console, Effect, Layer, Option, pipe } from "effect";
import { Command, Flag } from "effect/cli";

import { defaultDataDirectory, defaultWebRoot, defaultWorker } from "./default-places.ts";

/** @hime5 kiridashi-studio.default-port */
const DEFAULT_PORT = 4319;

/**
 * @hime5 kiridashi-studio.command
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
    yield* Console.log(studioAddress(port));
    return yield* pipe(Studio, Layer.provide(places), Layer.launch);
  }),
);

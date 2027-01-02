import { Effect, Option, pipe } from "effect";
import { Command, Flag } from "effect/cli";

import { defaultDataDirectory, defaultWebRoot, defaultWorker } from "./default-places.ts";
import { placeFlags } from "./place-flags.ts";
import { serve } from "./serve.ts";

/**
 * @hime5 kiridashi-studio.command
 * @stability unstable
 */
export const command = Command.make(
  "kiridashi",
  {
    ...placeFlags,
    worker: pipe(
      Flag.File("worker"),
      Flag.withDescription("Path of the kiridashi-worker executable."),
      Flag.optional,
    ),
  },
  Effect.fn(function* start({ dataDir, port, worker }) {
    const fallbackData = yield* defaultDataDirectory;
    const fallbackWorker = yield* defaultWorker;
    const webRoot = yield* defaultWebRoot;
    const places = {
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
    };
    return yield* serve(places, Effect.void);
  }),
);

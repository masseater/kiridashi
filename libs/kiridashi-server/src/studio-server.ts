import { Effect, Layer, Path, pipe } from "effect";

import { sqliteLedger } from "#/db/index.ts";
import { openBlobStore } from "#/storage/index.ts";

import { workerBinary } from "./stage-services.ts";
import { StudioPlaces } from "./studio-places.ts";
import { StudioServices } from "./studio-services.ts";

/** @hime5 kiridashi.server.storage */
const Storage = Layer.unwrap(
  Effect.gen(function* Storage_() {
    const { dataDirectory, workerPath } = yield* StudioPlaces;
    const path = yield* Path.Path;
    const modelDirectory = path.join(dataDirectory, "models");
    const ledger = sqliteLedger(path.join(dataDirectory, "kiridashi.sqlite"));
    return pipe(
      ledger,
      Layer.provideMerge(openBlobStore(dataDirectory)),
      Layer.provideMerge(workerBinary(workerPath, modelDirectory)),
    );
  }),
);

/**
 * @hime5 kiridashi.server.studio-live
 * @stability unstable
 */
export const StudioLive = pipe(StudioServices, Layer.provideMerge(Storage));

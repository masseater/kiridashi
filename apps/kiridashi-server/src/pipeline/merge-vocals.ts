import { SeparateResult } from "@kiridashi/studio-schema";
import type { SeparateManifest } from "@kiridashi/studio-schema";
import { Array as Arr, Effect } from "effect";

import {
  Blob,
  commitBlob,
  hasBlob,
  newStagedPath,
  pathOfBlob,
  removeBlob,
} from "#/storage/index.ts";

import { runLocally } from "./local-worker.ts";
import { blockCountOf } from "./separate.ts";
import type { Video } from "./stage.ts";

/** @stability unstable */
export const mergeVocals = Effect.fn(function* mergeVocals({ videoId, durationMs }: Video) {
  const keys = Arr.makeBy(blockCountOf(durationMs), (index) => Blob.VocalChunk({ videoId, index }));
  const isMerged = yield* hasBlob(Blob.Vocals({ videoId }));
  if (!isMerged) {
    const orderedChunkFlacPaths = yield* Effect.forEach(keys, (key) => pathOfBlob(key), {
      concurrency: 1,
    });
    const outputVocalsFlacPath = yield* newStagedPath;
    const manifest = {
      mode: "merge",
      orderedChunkFlacPaths,
      outputVocalsFlacPath,
    } as const satisfies typeof SeparateManifest.Type;
    yield* runLocally({ subcommand: "separate", manifest }, SeparateResult);
    yield* commitBlob(outputVocalsFlacPath, Blob.Vocals({ videoId }));
  }
  yield* Effect.forEach(keys, (key) => removeBlob(key), { concurrency: 1, discard: true });
});

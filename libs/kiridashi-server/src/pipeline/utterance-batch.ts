import { UtteranceId } from "@kiridashi/studio-schema";
import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Schema, pipe } from "effect";

import { atomically, insertChunk, readUtterances } from "#/db/index.ts";
import type { Chunk, Stage, Utterance } from "#/db/index.ts";

import { bundled, spanOf } from "./bundles.ts";
import { payloadOf } from "./payload.ts";

/** @hime5 kiridashi.pipeline.utterance-batch */
const UtteranceBatch = Schema.Struct({ utteranceIds: Schema.Array(UtteranceId) });

/** @hime5 kiridashi.pipeline.batch-limit */
type BatchLimit = Readonly<{ size: number; spanMs: number }>;

/** @stability unstable */
export const insertBatches = Effect.fn(function* insertBatches(
  place: Readonly<{ videoId: typeof VideoId.Type; stage: Stage }>,
  utterances: readonly Utterance[],
  limit: BatchLimit,
) {
  const batches = bundled(utterances, (batch, next) => {
    const { startMs, endMs } = spanOf([...batch, next]);
    return Arr.length(batch) < limit.size && endMs - startMs <= limit.spanMs;
  });
  yield* Effect.forEach(
    batches,
    (batch, index) => {
      const utteranceIds = pipe(
        batch,
        Arr.map(({ utteranceId }) => utteranceId),
      );
      const chunk = { chunkKey: String(index), payload: { utteranceIds } };
      return insertChunk(place.videoId, place.stage, chunk);
    },
    { concurrency: 1, discard: true },
  );
}, atomically);

/** @stability unstable */
export const idsOf = Effect.fn(function* idsOf(chunk: Chunk) {
  const { utteranceIds } = yield* payloadOf(UtteranceBatch, chunk);
  return utteranceIds;
});

/** @stability unstable */
export const batchOf = Effect.fn(function* batchOf(chunk: Chunk) {
  const utteranceIds = yield* idsOf(chunk);
  return yield* readUtterances(utteranceIds);
});

import { NonNegativeMs, SceneId, UtteranceId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Schema, pipe } from "effect";

import { atomically, insertChunk } from "#/db/index.ts";
import type { Utterance } from "#/db/index.ts";

import { bundled } from "./bundles.ts";
import { clusterVideo } from "./cluster-voices.ts";
import { proxyIndexOf } from "./proxy-of.ts";
import type { Video } from "./stage.ts";

/** @hime5 kiridashi.pipeline.vlm-batch-size */
const VLM_BATCH_SIZE = 100;

/** @hime5 kiridashi.pipeline.vlm-payload */
export const VlmPayload = Schema.Struct({
  sceneId: SceneId,
  proxyIndex: NonNegativeMs,
  utteranceIds: Schema.Array(UtteranceId),
});

/** @hime5 kiridashi.pipeline.placed */
type Placed = Readonly<{ utterance: Utterance; proxyIndex: number }>;

const isSamePlace = (batch: readonly Placed[], { utterance, proxyIndex }: Placed): boolean =>
  Arr.length(batch) < VLM_BATCH_SIZE &&
  pipe(
    batch,
    Arr.every(
      (placed) =>
        placed.proxyIndex === proxyIndex && placed.utterance.sceneId === utterance.sceneId,
    ),
  );

const payloadOfBatch = (batch: readonly Placed[]): readonly (typeof VlmPayload.Type)[] =>
  pipe(
    Option.toArray(Arr.head(batch)),
    Arr.map(({ utterance, proxyIndex }) => ({
      sceneId: utterance.sceneId,
      proxyIndex,
      utteranceIds: pipe(
        batch,
        Arr.map((placed) => placed.utterance.utteranceId),
      ),
    })),
  );

const payloadsOf = (
  required: readonly Utterance[],
  durationMs: number,
): readonly (typeof VlmPayload.Type)[] => {
  const placed = pipe(
    required,
    Arr.map((utterance) => ({ utterance, proxyIndex: proxyIndexOf(utterance, durationMs) })),
  );
  return pipe(bundled(placed, isSamePlace), Arr.flatMap(payloadOfBatch));
};

/** @stability unstable */
export const planObservation = Effect.fn(function* planObservation({ videoId, durationMs }: Video) {
  const required = yield* clusterVideo(videoId);
  yield* Effect.forEach(
    payloadsOf(required, durationMs),
    (payload, index) => insertChunk(videoId, "VLM", { chunkKey: String(index), payload }),
    { concurrency: 1, discard: true },
  );
}, atomically);

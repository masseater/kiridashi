import { inputReference, outputReference } from "@kiridashi/executor";
import {
  VIDEO_STATUS,
  STAGE,
  NonNegativeMs,
  SeparateManifest,
  SeparateResult,
  ZERO,
} from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Schema } from "effect";

import { atomically, insertChunk } from "#/db/index.ts";
import { Blob, commitBlob } from "#/storage/index.ts";

import { payloadOf } from "./payload.ts";
import { askStage, outputOf, withExcerpt } from "./stage-job.ts";
import type { StageOutcome, StageWork } from "./stage.ts";

/** @hime5 kiridashi.pipeline.separate-block-ms */
const BLOCK_MS = 60_000;

export const blockCountOf = (durationMs: number): number => Math.ceil(durationMs / BLOCK_MS);

/** @hime5 kiridashi.pipeline.separate-overlap-ms */
const OVERLAP_MS = 1000;

/** @hime5 kiridashi.pipeline.separate-output */
const OUTPUT = "vocals.flac";

/** @hime5 kiridashi.pipeline.separate-payload */
const SeparatePayload = Schema.Struct({
  index: NonNegativeMs,
  startMs: NonNegativeMs,
  endMs: NonNegativeMs,
});

/**
 * @hime5 kiridashi.pipeline.separate-stage
 * @stability unstable
 */
export const separateStage: StageWork = {
  stage: STAGE.separate,
  status: VIDEO_STATUS.separating,
  prepare: ({ videoId, durationMs }) => {
    const blocks = Arr.makeBy(blockCountOf(durationMs), (index) => ({
      index,
      startMs: index * BLOCK_MS,
      endMs: Math.min(index * BLOCK_MS + BLOCK_MS, durationMs),
    }));
    return atomically(
      Effect.forEach(
        blocks,
        (payload) => insertChunk(videoId, "SEPARATE", { chunkKey: String(payload.index), payload }),
        { concurrency: 1, discard: true },
      ),
    );
  },
  run: Effect.fn(function* run({ videoId, durationMs }, chunk, onProgress) {
    const { index, startMs, endMs } = yield* payloadOf(SeparatePayload, chunk);
    const range = {
      startMs: Math.max(startMs - OVERLAP_MS, ZERO),
      endMs: Math.min(endMs + OVERLAP_MS, durationMs),
    };
    return yield* withExcerpt(Blob.Audio({ videoId }), range, ({ file, offsetMs }) =>
      Effect.gen(function* separate() {
        const manifest = {
          mode: "chunk",
          audioFlacPath: inputReference(file.logicalName),
          chunkStartMs: startMs - offsetMs,
          chunkEndMs: endMs - offsetMs,
          overlapMs: OVERLAP_MS,
          outputChunkFlacPath: outputReference(OUTPUT),
        } as const;
        const { stage, schema } = { stage: "separate", schema: SeparateManifest } as const;
        const answer = yield* askStage(
          { stage, schema, manifest, chunkKey: chunk.chunkKey, inputs: [file], outputs: [OUTPUT] },
          SeparateResult,
          onProgress,
        );
        const staged = yield* outputOf(answer, OUTPUT);
        yield* commitBlob(staged, Blob.VocalChunk({ videoId, index }));
        return { backend: answer.backend, commit: Effect.void } satisfies StageOutcome;
      }),
    );
  }),
};

import { inputReference } from "@kiridashi/executor";
import { VIDEO_STATUS, STAGE, EmbedManifest, EmbedResult } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, pipe } from "effect";

import { listUtterances } from "#/db/index.ts";
import { Blob } from "#/storage/index.ts";

import { spanOf } from "./bundles.ts";
import { keepVoices } from "./keep-voices.ts";
import { askStage, backendOf, inHalves, withExcerpt } from "./stage-job.ts";
import type { StageOutcome, StageWork } from "./stage.ts";
import { batchOf, insertBatches } from "./utterance-batch.ts";

/** @hime5 kiridashi.pipeline.embed-batch */
const EMBED_BATCH = { size: 50, spanMs: 600_000 } as const;

/**
 * @hime5 kiridashi.pipeline.embed-stage
 * @stability unstable
 */
export const embedStage: StageWork = {
  stage: STAGE.embed,
  status: VIDEO_STATUS.embedding,
  prepare: Effect.fn(function* prepare({ videoId }) {
    const utterances = yield* listUtterances(videoId);
    yield* insertBatches({ videoId, stage: STAGE.embed }, utterances, EMBED_BATCH);
  }),
  run: Effect.fn(function* run({ videoId }, chunk, onProgress) {
    const utterances = yield* batchOf(chunk);
    return yield* withExcerpt(Blob.Vocals({ videoId }), spanOf(utterances), ({ file, offsetMs }) =>
      Effect.gen(function* embed() {
        const near = pipe(
          utterances,
          Arr.map(({ utteranceId, startMs, endMs }) => ({
            utteranceId,
            startMs: startMs - offsetMs,
            endMs: endMs - offsetMs,
          })),
        );
        const vocalsFlacPath = inputReference(file.logicalName);
        const job = { stage: "embed", chunkKey: chunk.chunkKey, inputs: [file] } as const;
        const answers = yield* inHalves(near, (items) =>
          askStage(
            { ...job, schema: EmbedManifest, manifest: { vocalsFlacPath, items } },
            EmbedResult,
            onProgress,
          ),
        );
        const voices = pipe(
          answers,
          Arr.flatMap(({ result }) => result.items),
        );
        const commit = keepVoices(voices);
        return { backend: backendOf(answers), commit } satisfies StageOutcome;
      }),
    );
  }),
};

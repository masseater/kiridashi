import { VIDEO_STATUS, STAGE, BACKEND } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, pipe } from "effect";

import { atomically, listUtterances, reclampVideo } from "#/db/index.ts";

import { markSliced, sliceLines } from "./slice-lines.ts";
import type { StageOutcome, StageWork } from "./stage.ts";
import { idsOf, insertBatches } from "./utterance-batch.ts";

/** @hime5 kiridashi.pipeline.slice-batch */
const SLICE_BATCH = { size: 100, spanMs: Number.MAX_SAFE_INTEGER } as const;

/**
 * @hime5 kiridashi.pipeline.slice-stage
 * @stability unstable
 */
export const sliceStage: StageWork = {
  stage: STAGE.slice,
  status: VIDEO_STATUS.slicing,
  prepare: Effect.fn(function* prepare({ videoId }) {
    const plan = Effect.gen(function* plan() {
      yield* reclampVideo(videoId);
      const utterances = yield* listUtterances(videoId);
      const unsliced = pipe(
        utterances,
        Arr.filter(({ vocalReady, thumbReady }) => !vocalReady || !thumbReady),
      );
      yield* insertBatches({ videoId, stage: STAGE.slice }, unsliced, SLICE_BATCH);
    });
    yield* atomically(plan);
  }),
  run: Effect.fn(function* run(video, chunk) {
    const utteranceIds = yield* idsOf(chunk);
    const lines = yield* sliceLines(video, utteranceIds);
    return { backend: BACKEND.local, commit: markSliced(lines) } satisfies StageOutcome;
  }),
};

import { inputReference } from "@kiridashi/executor";
import {
  VIDEO_STATUS,
  STAGE,
  TranscribeAsrResult,
  TranscribeManifest,
} from "@kiridashi/studio-schema";
import type { TranscribedSegment } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, String as Str, pipe } from "effect";

import { Blob } from "#/storage/index.ts";

import { spanOf } from "./bundles.ts";
import { keepSegments } from "./keep-segments.ts";
import { payloadOf } from "./payload.ts";
import { askStage, backendOf, inHalves, withExcerpt } from "./stage-job.ts";
import type { StageOutcome, StageWork } from "./stage.ts";
import { TranscribePayload, planTranscription } from "./transcribe-plan.ts";

/** @hime5 kiridashi.pipeline.language */
const LANGUAGE = "ja";

type Segment = typeof TranscribedSegment.Type;

const moved = <Part extends Readonly<{ startMs: number; endMs: number }>>(
  part: Part,
  byMs: number,
): Part => ({ ...part, startMs: part.startMs + byMs, endMs: part.endMs + byMs });

const movedSegment = (segment: Segment, byMs: number): Segment => ({
  ...moved(segment, byMs),
  words: pipe(
    segment.words,
    Arr.map((word) => moved(word, byMs)),
  ),
});

const isSpoken = ({ startMs, endMs, rawTranscript }: Segment): boolean =>
  endMs > startMs && pipe(rawTranscript, Str.trim, Str.isNonEmpty);

/**
 * @hime5 kiridashi.pipeline.transcribe-stage
 * @stability unstable
 */
export const transcribeStage: StageWork = {
  stage: STAGE.transcribe,
  status: VIDEO_STATUS.transcribing,
  prepare: planTranscription,
  run: Effect.fn(function* run(video, chunk, onProgress) {
    const { videoId } = video;
    const { islands } = yield* payloadOf(TranscribePayload, chunk);
    return yield* withExcerpt(Blob.Vocals({ videoId }), spanOf(islands), ({ file, offsetMs }) =>
      Effect.gen(function* transcribe() {
        const near = pipe(
          islands,
          Arr.map((island) => moved(island, -offsetMs)),
        );
        const given = {
          mode: "asr_islands",
          vocalsFlacPath: inputReference(file.logicalName),
          modelVariant: "large-v3-turbo-q8_0",
          language: LANGUAGE,
        } as const;
        const job = { stage: "transcribe", chunkKey: chunk.chunkKey, inputs: [file] } as const;
        const answers = yield* inHalves(near, (part) =>
          askStage(
            { ...job, schema: TranscribeManifest, manifest: { ...given, islands: part } },
            TranscribeAsrResult,
            onProgress,
          ),
        );
        const segments = pipe(
          answers,
          Arr.flatMap(({ result }) => result.segments),
          Arr.map((segment) => movedSegment(segment, offsetMs)),
          Arr.filter(isSpoken),
        );
        const commit = keepSegments(video, segments);
        return { backend: backendOf(answers), commit } satisfies StageOutcome;
      }),
    );
  }),
};

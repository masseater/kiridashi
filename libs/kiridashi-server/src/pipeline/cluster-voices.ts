import { VlmSelection, VoiceClustering } from "@kiridashi/studio-schema";
import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, HashSet, Option, Record as Rec, pipe } from "effect";

import {
  changeUtterance,
  listUtterances,
  readSettings,
  readUtteranceVoices,
  saveCluster,
} from "#/db/index.ts";
import type { Utterance, Voice } from "#/db/index.ts";

/** @hime5 kiridashi.pipeline.voiced */
type Voiced = Utterance & Readonly<{ embedding: Voice }>;

const voicedLines = Effect.fn(function* voicedLines(videoId: typeof VideoId.Type) {
  const utterances = yield* listUtterances(videoId);
  const voices = yield* readUtteranceVoices(videoId);
  const voiceById = Rec.fromEntries(
    pipe(
      voices,
      Arr.map(({ utteranceId, voice }) => [utteranceId, voice] as const),
    ),
  );
  return pipe(
    utterances,
    Arr.flatMap((utterance) =>
      pipe(
        Rec.get(voiceById, utterance.utteranceId),
        Option.map((embedding): Voiced => ({ ...utterance, embedding })),
        Option.toArray,
      ),
    ),
  );
});

type Clusters = ReturnType<typeof VoiceClustering.clusterVoices>;

const withCluster = (
  lines: readonly Voiced[],
  assignments: Clusters["assignments"],
): Parameters<typeof VlmSelection.selectForLocalVlm>[0] =>
  pipe(
    lines,
    Arr.zipWith(assignments, (line, { rawClusterId, clusterTier, centroidSimilarity }) => ({
      utteranceId: line.utteranceId,
      startMs: line.startMs,
      endMs: line.endMs,
      isOverlapped: line.isOverlapped,
      rawClusterId,
      clusterTier,
      centroidSimilarity,
    })),
  );

/** @stability unstable */
export const clusterVideo = Effect.fn(function* clusterVideo(videoId: typeof VideoId.Type) {
  const { routing, colabGpuPreference } = yield* readSettings;
  const lines = yield* voicedLines(videoId);
  const { assignments } = VoiceClustering.clusterVoices(lines);
  yield* Effect.forEach(assignments, (assignment) => saveCluster(assignment), {
    concurrency: 1,
    discard: true,
  });
  const isEveryLine = VlmSelection.coversEveryUtterance(routing.vlm, colabGpuPreference);
  const selected = VlmSelection.selectForLocalVlm(withCluster(lines, assignments));
  const required = pipe(
    lines,
    Arr.filter(({ utteranceId }) => isEveryLine || HashSet.has(selected, utteranceId)),
  );
  yield* Effect.forEach(
    required,
    ({ utteranceId }) => changeUtterance(utteranceId, { vlmRequired: true }),
    { concurrency: 1, discard: true },
  );
  return required satisfies readonly Utterance[];
});

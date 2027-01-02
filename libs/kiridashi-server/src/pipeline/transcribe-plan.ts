import { VlmSelection, SpeechIsland } from "@kiridashi/studio-schema";
import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Number as Num, Schema, pipe } from "effect";

import { atomically, insertChunk, insertIsland, listScenes, moveScene } from "#/db/index.ts";

import { bundled, spanOf } from "./bundles.ts";
import { detectSpeech } from "./detect-speech.ts";
import { mergeVocals } from "./merge-vocals.ts";
import type { Video } from "./stage.ts";

/** @hime5 kiridashi.pipeline.transcribe-speech-ms */
const BUNDLE_SPEECH_MS = 180_000;

/** @hime5 kiridashi.pipeline.transcribe-span-ms */
const BUNDLE_SPAN_MS = 600_000;

/** @hime5 kiridashi.pipeline.transcribe-payload */
export const TranscribePayload = Schema.Struct({ islands: Schema.Array(SpeechIsland) });

type Island = typeof SpeechIsland.Type;

const speechMs = (islands: readonly Island[]): number =>
  pipe(
    islands,
    Arr.map(({ startMs, endMs }) => endMs - startMs),
    Num.sumAll,
  );

const fitsBundle = (bundle: readonly Island[], next: Island): boolean => {
  const grown = [...bundle, next];
  const { startMs, endMs } = spanOf(grown);
  return speechMs(grown) <= BUNDLE_SPEECH_MS && endMs - startMs <= BUNDLE_SPAN_MS;
};

const alignScenes = Effect.fn(function* alignScenes(
  videoId: typeof VideoId.Type,
  islands: readonly Island[],
) {
  const scenes = yield* listScenes(videoId);
  const ranges = VlmSelection.alignScenesToSilence(scenes, islands);
  yield* Effect.forEach(
    pipe(scenes, Arr.zip(ranges)),
    ([{ sceneId }, range]) => moveScene(sceneId, range),
    { concurrency: 1, discard: true },
  );
});

const savePlan = Effect.fn(function* savePlan(
  videoId: typeof VideoId.Type,
  islands: readonly Island[],
) {
  yield* Effect.forEach(islands, (island) => insertIsland(videoId, island), {
    concurrency: 1,
    discard: true,
  });
  yield* alignScenes(videoId, islands);
  yield* Effect.forEach(
    bundled(islands, fitsBundle),
    (bundle, index) =>
      insertChunk(videoId, "TRANSCRIBE", { chunkKey: String(index), payload: { islands: bundle } }),
    { concurrency: 1, discard: true },
  );
});

/** @stability unstable */
export const planTranscription = Effect.fn(function* planTranscription(video: Video) {
  const { videoId } = video;
  yield* mergeVocals(video);
  const islands = yield* detectSpeech(videoId);
  yield* atomically(savePlan(videoId, islands));
});

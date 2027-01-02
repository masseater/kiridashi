import { DetectVadResult, SCENE_SILENCE_MS } from "@kiridashi/studio-schema";
import type { TranscribeManifest, VideoId } from "@kiridashi/studio-schema";
import { Effect } from "effect";

import { Blob, pathOfBlob } from "#/storage/index.ts";

import { runLocally } from "./local-worker.ts";

/** @hime5 kiridashi.pipeline.speech-threshold */
const SPEECH_THRESHOLD = 0.45;

/** @hime5 kiridashi.pipeline.island-silence-ms */
const ISLAND_SILENCE_MS = 600;

/** @stability unstable */
export const detectSpeech = Effect.fn(function* detectSpeech(videoId: typeof VideoId.Type) {
  const vocalsFlacPath = yield* pathOfBlob(Blob.Vocals({ videoId }));
  const manifest = {
    mode: "detect_vad",
    vocalsFlacPath,
    speechThreshold: SPEECH_THRESHOLD,
    minSilenceSplitMs: ISLAND_SILENCE_MS,
    sceneSilenceBoundaryMs: SCENE_SILENCE_MS,
  } as const satisfies typeof TranscribeManifest.Type;
  const { islands } = yield* runLocally({ subcommand: "transcribe", manifest }, DetectVadResult);
  return islands;
});

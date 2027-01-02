import { Blake3Hex, ONE, SCENE_DURATION_MS, VideoId, ZERO } from "@kiridashi/studio-schema";
import type { ProbeResult } from "@kiridashi/studio-schema";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Video } from "#/pipeline/index.ts";

/** @hime5 kiridashi.testing.movie-ms */
export const MOVIE_MS = 7_200_000;

/** @hime5 kiridashi.testing.line-count */
export const LINE_COUNT = 2000;

/** @hime5 kiridashi.testing.line-spacing-ms */
const LINE_SPACING_MS = 3600;

/** @hime5 kiridashi.testing.line-offset-ms */
const LINE_OFFSET_MS = 400;

/** @hime5 kiridashi.testing.line-base-ms */
const LINE_BASE_MS = 1200;

/** @hime5 kiridashi.testing.line-step-ms */
const LINE_STEP_MS = 20;

/** @hime5 kiridashi.testing.speaker-count */
const SPEAKER_COUNT = 4;

/** @hime5 kiridashi.testing.stranger-every */
const STRANGER_EVERY = 97;

/** @hime5 kiridashi.testing.voice-count */
export const VOICE_COUNT = SPEAKER_COUNT + Math.ceil(LINE_COUNT / STRANGER_EVERY);

/** @hime5 kiridashi.testing.video-facts */
const FACTS = { width: 1920, height: 1080, fpsNum: 24, fpsDen: 1 } as const;

/** @hime5 kiridashi.testing.fingerprint-length */
const FINGERPRINT_LENGTH = 64;

/** @hime5 kiridashi.testing.ulid-length */
const ULID_LENGTH = 26;

/** @hime5 kiridashi.testing.fingerprint */
const FINGERPRINT = pipe("a", Str.repeat(FINGERPRINT_LENGTH), (hex) => Blake3Hex.make(hex));

/** @hime5 kiridashi.testing.movie */
export const MOVIE: Video = {
  ...FACTS,
  videoId: VideoId.make(`vid_${Str.repeat(ULID_LENGTH)("0")}`),
  contentFingerprint: FINGERPRINT,
  sourcePath: "/movies/imagined.mp4",
  title: "imagined",
  durationMs: MOVIE_MS,
  stageStatus: "PROBING",
  lastError: Option.getOrNull(Option.none()),
  createdAt: ZERO,
  updatedAt: ZERO,
};

const voiceOfLine = (index: number): number => {
  if (index % STRANGER_EVERY === STRANGER_EVERY - ONE) {
    return SPEAKER_COUNT + Math.floor(index / STRANGER_EVERY);
  }
  return index % SPEAKER_COUNT;
};

/** @hime5 kiridashi.testing.islands */
export const ISLANDS = Arr.makeBy(LINE_COUNT, (islandIndex) => {
  const startMs = islandIndex * LINE_SPACING_MS + LINE_OFFSET_MS;
  const durationMs = LINE_BASE_MS + voiceOfLine(islandIndex) * LINE_STEP_MS;
  return { islandIndex, startMs, endMs: startMs + durationMs };
});

export const voiceOfSpan = ({
  startMs,
  endMs,
}: Readonly<{ startMs: number; endMs: number }>): number =>
  Math.round((endMs - startMs - LINE_BASE_MS) / LINE_STEP_MS);

/** @hime5 kiridashi.testing.scene-ranges */
export const SCENE_RANGES = Arr.makeBy(Math.ceil(MOVIE_MS / SCENE_DURATION_MS), (sceneIndex) => ({
  sceneIndex,
  startMs: sceneIndex * SCENE_DURATION_MS,
  endMs: Math.min((sceneIndex + ONE) * SCENE_DURATION_MS, MOVIE_MS),
}));

export const probed = (
  audioFlacPath: string,
  scenes: (typeof ProbeResult.Type)["scenes"],
): typeof ProbeResult.Type => ({
  ...FACTS,
  contentFingerprint: FINGERPRINT,
  durationMs: MOVIE_MS,
  audioFlacPath,
  scenes,
});

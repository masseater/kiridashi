import { EXPORT_FORMAT, SliceVideoResult } from "@kiridashi/studio-schema";
import type { ExportZipRequest } from "@kiridashi/studio-schema";
import { Effect, pipe } from "effect";

import { atomically, changeUtterance, findVideo } from "#/db/index.ts";
import type { Utterance } from "#/db/index.ts";
import { markSliced, runLocally, sliceLines, stagedPath } from "#/pipeline/index.ts";
import { Blob, commitBlob, pathOfBlob } from "#/storage/index.ts";

const cutClip = Effect.fn(function* cutClip({
  videoId,
  utteranceId,
  clampedStartMs,
  clampedEndMs,
}: Utterance) {
  const { sourcePath } = yield* findVideo(videoId);
  const outputClipMp4Path = yield* stagedPath;
  const manifest = { sourcePath, utteranceId, clampedStartMs, clampedEndMs, outputClipMp4Path };
  yield* runLocally({ subcommand: "slice-video", manifest }, SliceVideoResult);
  yield* commitBlob(outputClipMp4Path, Blob.Clip({ utteranceId }));
  yield* changeUtterance(utteranceId, { clipCacheReady: true });
}, Effect.scoped);

const cutVocal = Effect.fn(function* cutVocal({ videoId, utteranceId }: Utterance) {
  const video = yield* findVideo(videoId);
  const lines = yield* sliceLines(video, [utteranceId]);
  yield* pipe(markSliced(lines), atomically);
});

/** @stability unstable */
export const vocalFile = Effect.fn(function* vocalFile(line: Utterance) {
  yield* Effect.when(cutVocal(line), Effect.succeed(!line.vocalReady));
  return yield* pathOfBlob(Blob.Vocal({ utteranceId: line.utteranceId }));
});

/** @stability unstable */
export const clipFile = Effect.fn(function* clipFile(line: Utterance) {
  yield* Effect.when(cutClip(line), Effect.succeed(!line.clipCacheReady));
  return yield* pathOfBlob(Blob.Clip({ utteranceId: line.utteranceId }));
});

export type ExportFormat = (typeof ExportZipRequest.Type)["format"];

/** @stability unstable */
export const exportedFile = (
  line: Utterance,
  format: ExportFormat,
): ReturnType<typeof clipFile> => {
  if (format === EXPORT_FORMAT.movie) {
    return clipFile(line);
  }
  return vocalFile(line);
};

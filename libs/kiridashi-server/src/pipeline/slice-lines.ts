import { ONE, SliceResult, TWO } from "@kiridashi/studio-schema";
import type { SliceManifest, UtteranceId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Semaphore, pipe } from "effect";

import { changeUtterance, readUtterances } from "#/db/index.ts";
import type { Utterance } from "#/db/index.ts";
import { Blob, commitBlob, pathOfBlob } from "#/storage/index.ts";

import { runLocally } from "./local-worker.ts";
import { stagedPath } from "./stage-job.ts";
import type { Video } from "./stage.ts";

/** @hime5 kiridashi.pipeline.fade-ms */
const FADE_MS = 15;

/** @hime5 kiridashi.pipeline.file-concurrency */
const FILE_CONCURRENCY = 16;

const stagedLine = Effect.fn(function* stagedLine(line: Utterance) {
  const { utteranceId, startMs, endMs, clampedStartMs, clampedEndMs } = line;
  const outputVocalWavPath = yield* stagedPath;
  const outputThumbWebpPath = yield* stagedPath;
  return {
    utteranceId,
    clampedStartMs,
    clampedEndMs,
    thumbAtMs: Math.floor((startMs + endMs) / TWO),
    outputVocalWavPath,
    outputThumbWebpPath,
  };
});

type StagedLine = Readonly<Effect.Success<ReturnType<typeof stagedLine>>>;

/** @stability unstable */
export const stageLines = Effect.fn(function* stageLines(
  { videoId, sourcePath }: Video,
  lines: readonly Utterance[],
) {
  const vocalsFlacPath = yield* pathOfBlob(Blob.Vocals({ videoId }));
  const items = yield* Effect.forEach(lines, (line) => stagedLine(line), { concurrency: 1 });
  const manifest = {
    vocalsFlacPath,
    sourcePath,
    fadeMs: FADE_MS,
    items,
  } satisfies typeof SliceManifest.Type;
  yield* runLocally({ subcommand: "slice", manifest }, SliceResult);
  return items;
});

const keepLine = Effect.fn(function* keepLine({
  utteranceId,
  outputVocalWavPath,
  outputThumbWebpPath,
}: StagedLine) {
  yield* commitBlob(outputVocalWavPath, Blob.Vocal({ utteranceId }));
  yield* commitBlob(outputThumbWebpPath, Blob.Thumb({ utteranceId }));
});

/** @hime5 kiridashi.pipeline.slice-turns */
const sliceTurns = Semaphore.makeUnsafe(ONE);

const sliceCurrent = Effect.fn(function* sliceCurrent(
  video: Video,
  utteranceIds: readonly (typeof UtteranceId.Type)[],
) {
  const lines = yield* readUtterances(utteranceIds);
  const items = yield* stageLines(video, lines);
  yield* Effect.forEach(items, (item) => keepLine(item), {
    concurrency: FILE_CONCURRENCY,
    discard: true,
  });
  return lines;
}, Effect.scoped);

/** @stability unstable */
export const sliceLines = (
  video: Video,
  utteranceIds: readonly (typeof UtteranceId.Type)[],
): ReturnType<typeof sliceCurrent> =>
  pipe(sliceCurrent(video, utteranceIds), sliceTurns.withPermits(ONE));

const isStill =
  (sliced: readonly Utterance[]) =>
  ({ utteranceId, clampedStartMs, clampedEndMs }: Utterance): boolean =>
    pipe(
      sliced,
      Arr.some(
        (line) =>
          line.utteranceId === utteranceId &&
          line.clampedStartMs === clampedStartMs &&
          line.clampedEndMs === clampedEndMs,
      ),
    );

/** @stability unstable */
export const markSliced = Effect.fn(function* markSliced(lines: readonly Utterance[]) {
  const ids = pipe(
    lines,
    Arr.map(({ utteranceId }) => utteranceId),
  );
  const current = yield* readUtterances(ids);
  const unmoved = pipe(current, Arr.filter(isStill(lines)));
  yield* Effect.forEach(
    unmoved,
    ({ utteranceId }) => changeUtterance(utteranceId, { vocalReady: true, thumbReady: true }),
    { concurrency: 1, discard: true },
  );
});

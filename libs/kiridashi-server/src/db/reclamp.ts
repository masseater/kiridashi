import { PaddingClamp, ONE } from "@kiridashi/studio-schema";
import type { UtteranceId, VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { changeUtterance, listUtterances } from "./utterances.ts";
import type { Utterance } from "./utterances.ts";
import { findVideo } from "./videos.ts";

/** @hime5 kiridashi.db.clamped */
type Clamped = Readonly<{
  utterance: Utterance;
  clampedStartMs: number;
  clampedEndMs: number;
}>;

const clampedIn =
  (kept: readonly Utterance[], durationMs: number) =>
  (utterance: Utterance): Clamped => {
    const { utteranceIndex, startMs, endMs, padPreMs, padPostMs } = utterance;
    const prevEndMs = pipe(
      kept,
      Arr.findLast((other) => other.utteranceIndex < utteranceIndex),
      Option.map((previous) => previous.endMs),
      Option.getOrNull,
    );
    const nextStartMs = pipe(
      kept,
      Arr.findFirst((other) => other.utteranceIndex > utteranceIndex),
      Option.map((next) => next.startMs),
      Option.getOrNull,
    );
    const given = { startMs, endMs, padPreMs, padPostMs, durationMs, prevEndMs, nextStartMs };
    return { utterance, ...PaddingClamp.clampPadding(given) };
  };

const isMoved = ({ utterance, clampedStartMs, clampedEndMs }: Clamped): boolean =>
  utterance.clampedStartMs !== clampedStartMs || utterance.clampedEndMs !== clampedEndMs;

/** @stability unstable */
export const reclampVideo = Effect.fn(function* reclampVideo(videoId: typeof VideoId.Type) {
  const { durationMs } = yield* findVideo(videoId);
  const utterances = yield* listUtterances(videoId);
  const kept = pipe(
    utterances,
    Arr.filter(({ isDiscarded }) => !isDiscarded),
  );
  const moved = pipe(utterances, Arr.map(clampedIn(kept, durationMs)), Arr.filter(isMoved));
  yield* Effect.forEach(
    moved,
    ({ utterance, clampedStartMs, clampedEndMs }) =>
      changeUtterance(utterance.utteranceId, {
        clampedStartMs,
        clampedEndMs,
        vocalReady: false,
        clipCacheReady: false,
      }),
    { concurrency: ONE, discard: true },
  );
  return pipe(
    moved,
    Arr.map(({ utterance }): typeof UtteranceId.Type => utterance.utteranceId),
  );
});

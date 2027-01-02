import type { UtteranceId, VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { listVideos, readUtterances, refreshCentroid } from "#/db/index.ts";
import type { Utterance } from "#/db/index.ts";
import { LedgerError } from "#/ledger-error.ts";
import { StudioEvents } from "#/pipeline/index.ts";

/** @stability unstable */
export const existingLines = Effect.fn(function* existingLines(
  utteranceIds: readonly (typeof UtteranceId.Type)[],
) {
  const lines = yield* readUtterances(utteranceIds);
  if (Arr.isReadonlyArrayNonEmpty(lines)) {
    return lines;
  }
  return yield* LedgerError.make({ message: "発話が見つからない" });
});

export const videosOf = (lines: readonly Utterance[]): readonly (typeof VideoId.Type)[] =>
  pipe(
    lines,
    Arr.map(({ videoId }) => videoId),
    Arr.dedupe,
  );

/** @stability unstable */
export const refreshSpeakers = Effect.fn(function* refreshSpeakers(lines: readonly Utterance[]) {
  const speakers = pipe(
    lines,
    Arr.flatMap(({ characterId }) => pipe(Option.fromNullOr(characterId), Option.toArray)),
    Arr.dedupe,
  );
  yield* Effect.forEach(speakers, (speaker) => refreshCentroid(speaker), {
    concurrency: 1,
    discard: true,
  });
});

/** @stability unstable */
export const publishMutated = Effect.fn(function* publishMutated(
  videoIds: readonly (typeof VideoId.Type)[],
  mutatedScope: "both" | "characters" | "utterances",
) {
  const { publish } = yield* StudioEvents;
  yield* Effect.forEach(
    videoIds,
    (videoId) => publish({ _tag: "LedgerMutated", videoId, mutatedScope }),
    { concurrency: 1, discard: true },
  );
});

/**
 * @hime5 kiridashi.commands.publish-cast
 * @stability unstable
 */
export const publishCast = Effect.gen(function* publishCast() {
  const videos = yield* listVideos;
  yield* publishMutated(
    pipe(
      videos,
      Arr.map(({ videoId }) => videoId),
    ),
    "both",
  );
});

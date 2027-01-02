import type { StudioCommand } from "@kiridashi/studio-schema";
import { ONE } from "@kiridashi/studio-schema";
import { Effect, pipe } from "effect";

import {
  atomically,
  changeUtterance,
  findCharacter,
  reclampVideo,
  refreshCentroid,
} from "#/db/index.ts";
import { Reslicer } from "#/pipeline/index.ts";

import { existingLines, publishMutated, refreshSpeakers, videosOf } from "./mutated.ts";

type Command<Tag extends (typeof StudioCommand.Type)["_tag"]> = Extract<
  typeof StudioCommand.Type,
  { readonly _tag: Tag }
>;

/** @hime5 kiridashi.commands.in-order */
const IN_ORDER = { concurrency: 1, discard: true } as const;

/** @stability unstable */
export const reassign = Effect.fn(function* reassign({
  utteranceIds,
  characterId,
}: Command<"ReassignUtterances">) {
  const lines = yield* existingLines(utteranceIds);
  const change = Effect.gen(function* change() {
    yield* findCharacter(characterId);
    yield* Effect.forEach(
      lines,
      ({ utteranceId }) =>
        changeUtterance(utteranceId, { characterId, assignmentSource: "user", confidence: ONE }),
      IN_ORDER,
    );
    yield* refreshSpeakers(lines);
    yield* refreshCentroid(characterId);
  });
  yield* atomically(change);
  yield* publishMutated(videosOf(lines), "both");
});

/** @stability unstable */
export const toggleDiscard = Effect.fn(function* toggleDiscard({
  utteranceIds,
  isDiscarded,
}: Command<"ToggleDiscardUtterances">) {
  const reslicer = yield* Reslicer;
  const lines = yield* existingLines(utteranceIds);
  const videoIds = videosOf(lines);
  const change = Effect.gen(function* change() {
    yield* Effect.forEach(
      lines,
      ({ utteranceId }) => changeUtterance(utteranceId, { isDiscarded }),
      IN_ORDER,
    );
    yield* refreshSpeakers(lines);
    yield* Effect.forEach(videoIds, (videoId) => reclampVideo(videoId), IN_ORDER);
  });
  yield* atomically(change);
  yield* publishMutated(videoIds, "both");
  yield* Effect.forEach(videoIds, (videoId) => reslicer.resliceStale(videoId), IN_ORDER);
});

/** @stability unstable */
export const updateTranscript = Effect.fn(function* updateTranscript({
  utteranceId,
  transcript,
}: Command<"UpdateUtteranceTranscript">) {
  const lines = yield* existingLines([utteranceId]);
  yield* changeUtterance(utteranceId, { transcript });
  yield* publishMutated(videosOf(lines), "utterances");
});

/** @stability unstable */
export const adjustPadding = Effect.fn(function* adjustPadding({
  utteranceId,
  padPreMs,
  padPostMs,
}: Command<"AdjustUtterancePadding">) {
  const reslicer = yield* Reslicer;
  const lines = yield* existingLines([utteranceId]);
  const videoIds = videosOf(lines);
  yield* pipe(
    changeUtterance(utteranceId, { padPreMs, padPostMs }),
    Effect.andThen(Effect.forEach(videoIds, (videoId) => reclampVideo(videoId), IN_ORDER)),
    atomically,
  );
  yield* publishMutated(videoIds, "utterances");
  yield* Effect.forEach(videoIds, (videoId) => reslicer.resliceStale(videoId), IN_ORDER);
});

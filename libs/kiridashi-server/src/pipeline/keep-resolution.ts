import type { CharacterId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, HashMap, Option, pipe } from "effect";

import { changeUtterance, readUtterances, refreshCentroid, saveCharacter } from "#/db/index.ts";
import type { Character, Utterance } from "#/db/index.ts";

import { patchedLines } from "./staged-changes.ts";
import type { StagedChanges } from "./staged-changes.ts";

const keepLine = ({
  utteranceId,
  characterId,
  transcript,
  assignmentSource,
  isDiscarded,
  confidence,
}: Utterance): ReturnType<typeof changeUtterance> =>
  changeUtterance(utteranceId, {
    characterId,
    transcript,
    assignmentSource,
    isDiscarded,
    confidence,
  });

const speakersOf = (lines: readonly Utterance[]): readonly (typeof CharacterId.Type)[] =>
  pipe(
    lines,
    Arr.flatMap(({ characterId }) => pipe(Option.fromNullOr(characterId), Option.toArray)),
    Arr.dedupe,
  );

/** @stability unstable */
export const keepResolution = Effect.fn(function* keepResolution(
  characters: readonly Character[],
  staged: StagedChanges,
) {
  const before = yield* pipe(staged.patches, HashMap.keys, Arr.fromIterable, readUtterances);
  const after = patchedLines(staged, before);
  yield* Effect.forEach(characters, (character) => saveCharacter(character), {
    concurrency: 1,
    discard: true,
  });
  yield* Effect.forEach(after, keepLine, { concurrency: 1, discard: true });
  yield* Effect.forEach(speakersOf([...before, ...after]), (speaker) => refreshCentroid(speaker), {
    concurrency: 1,
    discard: true,
  });
});

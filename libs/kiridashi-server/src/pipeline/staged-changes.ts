import type { UtteranceId, VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, HashMap, Option, pipe } from "effect";

import type { Character, Utterance } from "#/db/index.ts";

import type { CharacterDraft, UtterancePatch, VideoText } from "./resolver-types.ts";

/** @hime5 kiridashi.pipeline.staged-character */
export type StagedCharacter = Readonly<{
  character: Character;
  avatarSource: Option.Option<typeof UtteranceId.Type>;
}>;

/** @hime5 kiridashi.pipeline.staged-changes */
export type StagedChanges = Readonly<{
  characters: readonly StagedCharacter[];
  patches: HashMap.HashMap<typeof UtteranceId.Type, UtterancePatch>;
}>;

/** @hime5 kiridashi.pipeline.nothing-staged */
export const NOTHING_STAGED: StagedChanges = {
  characters: [],
  patches: HashMap.empty(),
};

export const withCharacter = (
  { characters, patches }: StagedChanges,
  staged: StagedCharacter,
): StagedChanges => {
  const others = pipe(
    characters,
    Arr.filter(({ character }) => character.characterId !== staged.character.characterId),
  );
  return { characters: [...others, staged], patches };
};

export const withPatch = (
  { characters, patches }: StagedChanges,
  patch: UtterancePatch,
): StagedChanges => {
  const before = HashMap.get(patches, patch.utteranceId);
  const merged = {
    ...patch,
    characterId: pipe(
      patch.characterId,
      Option.orElse(() =>
        pipe(
          before,
          Option.flatMap(({ characterId }) => characterId),
        ),
      ),
    ),
    correctedTranscript: pipe(
      patch.correctedTranscript,
      Option.orElse(() =>
        pipe(
          before,
          Option.flatMap((earlier) => earlier.correctedTranscript),
        ),
      ),
    ),
  };
  return { characters, patches: pipe(patches, HashMap.set(patch.utteranceId, merged)) };
};

const scopeOf = (
  isMainCharacter: boolean,
  videoId: typeof VideoId.Type,
): Option.Option<typeof VideoId.Type> =>
  pipe(
    Option.some(videoId),
    Option.filter(() => !isMainCharacter),
  );

export const draftedCharacter = (
  before: Character,
  { name, isProvisionalName, isMainCharacter, personaNotes }: CharacterDraft,
  videoId: typeof VideoId.Type,
): Character => ({
  ...before,
  name,
  isProvisionalName,
  isMainCharacter,
  personaNotes,
  scopeVideoId: pipe(scopeOf(isMainCharacter, videoId), Option.getOrNull),
});

const patchedLine = (
  line: Utterance,
  { characterId, correctedTranscript, isDiscarded, confidence }: UtterancePatch,
): Utterance => ({
  ...line,
  characterId: pipe(
    characterId,
    Option.getOrElse(() => line.characterId),
  ),
  transcript: pipe(
    correctedTranscript,
    Option.getOrElse(() => line.transcript),
  ),
  assignmentSource: "agent",
  isDiscarded,
  confidence,
});

const patchFor = (
  { patches }: StagedChanges,
  { utteranceId, assignmentSource }: Utterance,
): Option.Option<UtterancePatch> =>
  pipe(
    HashMap.get(patches, utteranceId),
    Option.filter(() => assignmentSource !== "user"),
  );

export const patchedLines = (
  staged: StagedChanges,
  lines: readonly Utterance[],
): readonly Utterance[] =>
  pipe(
    lines,
    Arr.flatMap((line) =>
      pipe(
        patchFor(staged, line),
        Option.map((patch) => patchedLine(line, patch)),
        Option.toArray,
      ),
    ),
  );

export const withStaged = (
  { utterances, characters }: VideoText,
  staged: StagedChanges,
): VideoText => {
  const changed = pipe(
    staged.characters,
    Arr.map(({ character }) => character),
  );
  const isKept = ({ characterId }: Character): boolean =>
    !pipe(
      changed,
      Arr.some((character) => character.characterId === characterId),
    );
  return {
    utterances: pipe(
      utterances,
      Arr.map((line) =>
        pipe(
          patchFor(staged, line),
          Option.match({ onNone: () => line, onSome: (patch) => patchedLine(line, patch) }),
        ),
      ),
    ),
    characters: [...pipe(characters, Arr.filter(isKept)), ...changed],
  };
};

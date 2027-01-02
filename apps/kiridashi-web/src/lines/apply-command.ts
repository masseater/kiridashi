import { PaddingClamp } from "@kiridashi/studio-schema";
import type { StudioCommand, StudioOverview, VideoLedger } from "@kiridashi/studio-schema";
import { Array as Arr, Match, Option, Predicate, pipe } from "effect";

import type { Line } from "./line-filter.ts";

export type Ledger = typeof VideoLedger.Type;

export type Overview = typeof StudioOverview.Type;

export type AnyCommand = typeof StudioCommand.Type;

/** @hime5 kiridashi-web.lines.certain */
const CERTAIN = 1;

type CommandOf<Tag extends AnyCommand["_tag"]> = Extract<AnyCommand, { readonly _tag: Tag }>;

const withLines =
  (isChanged: (line: Line) => boolean, change: Partial<Line>) =>
  (ledger: Ledger): Ledger => ({
    ...ledger,
    utterances: pipe(
      ledger.utterances,
      Arr.map((line) => {
        if (isChanged(line)) {
          return { ...line, ...change };
        }
        return line;
      }),
    ),
  });

const among =
  (utteranceIds: readonly string[]) =>
  ({ utteranceId }: Line): boolean =>
    pipe(utteranceIds, Arr.contains<string>(utteranceId));

const reassigned = ({
  utteranceIds,
  characterId,
}: CommandOf<"ReassignUtterances">): ((ledger: Ledger) => Ledger) =>
  withLines(among(utteranceIds), { characterId, assignmentSource: "user", confidence: CERTAIN });

const renamed =
  ({ characterId, name, isProvisionalName }: CommandOf<"RenameCharacter">) =>
  (ledger: Ledger): Ledger => ({
    ...ledger,
    characters: pipe(
      ledger.characters,
      Arr.map((character) => {
        if (character.characterId === characterId) {
          return { ...character, name, isProvisionalName };
        }
        return character;
      }),
    ),
  });

const merged =
  ({ sourceCharacterId, targetCharacterId }: CommandOf<"MergeCharacters">) =>
  (ledger: Ledger): Ledger =>
    pipe(
      {
        ...ledger,
        characters: pipe(
          ledger.characters,
          Arr.filter(({ characterId }) => characterId !== sourceCharacterId),
        ),
      },
      withLines((line) => line.characterId === sourceCharacterId, {
        characterId: targetCharacterId,
      }),
    );

const padded =
  ({ utteranceId, padPreMs, padPostMs }: CommandOf<"AdjustUtterancePadding">) =>
  (ledger: Ledger): Ledger => {
    const neighbourOf = (line: Line, isBefore: boolean): Option.Option<Line> => {
      const spoken = pipe(
        ledger.utterances,
        Arr.filter((other) => !other.isDiscarded || other.utteranceId === utteranceId),
      );
      const at = pipe(
        spoken,
        Arr.findFirstIndex((other) => other.utteranceId === line.utteranceId),
      );
      return pipe(
        at,
        Option.flatMap((index) => Arr.get(spoken, index + Number(!isBefore) - Number(isBefore))),
      );
    };
    return pipe(
      ledger.utterances,
      Arr.findFirst(among([utteranceId])),
      Option.match({
        onNone: () => ledger,
        onSome: (line) => {
          const previous = pipe(
            neighbourOf(line, true),
            Option.map(({ endMs }) => endMs),
          );
          const next = pipe(
            neighbourOf(line, false),
            Option.map(({ startMs }) => startMs),
          );
          const clamped = PaddingClamp.clampPadding({
            startMs: line.startMs,
            endMs: line.endMs,
            padPreMs,
            padPostMs,
            durationMs: Number.MAX_SAFE_INTEGER,
            prevEndMs: Option.getOrNull(previous),
            nextStartMs: Option.getOrNull(next),
          });
          return pipe(
            ledger,
            withLines(among([utteranceId]), { padPreMs, padPostMs, ...clamped, vocalReady: false }),
          );
        },
      }),
    );
  };

const untouched = (ledger: Ledger): Ledger => ledger;

/** @stability experimental */
export const applyToLedger: (command: AnyCommand) => (ledger: Ledger) => Ledger =
  Match.typeTags<AnyCommand>()({
    IngestVideo: () => untouched,
    PauseVideoJob: () => untouched,
    ResumeVideoJob: () => untouched,
    UpdateRoutingConfig: () => untouched,
    ReassignUtterances: reassigned,
    ToggleDiscardUtterances: ({ utteranceIds, isDiscarded }) =>
      withLines(among(utteranceIds), { isDiscarded }),
    UpdateUtteranceTranscript: ({ utteranceId, transcript }) =>
      withLines(among([utteranceId]), { transcript }),
    AdjustUtterancePadding: padded,
    RenameCharacter: renamed,
    MergeCharacters: merged,
  });

/** @stability experimental */
export const applyToOverview =
  (command: AnyCommand) =>
  (overview: Overview): Overview => {
    if (!Predicate.isTagged(command, "UpdateRoutingConfig")) {
      return overview;
    }
    const { routing, colabGpuPreference, autoFallbackToLocal } = command;
    return { ...overview, settings: { routing, colabGpuPreference, autoFallbackToLocal } };
  };

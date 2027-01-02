import { ONE, ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";
import type { Schema } from "effect";

import type { Character, ResolveScope, Utterance, VideoText } from "./resolver-ledger.ts";

/** @hime5 kiridashi.resolver.ms-per-second */
const MS_PER_SECOND = 1000;

/** @hime5 kiridashi.resolver.seconds-per-minute */
const SECONDS_PER_MINUTE = 60;

/** @hime5 kiridashi.resolver.tenths-per-second */
const TENTHS_PER_SECOND = 10;

/** @hime5 kiridashi.resolver.clock-width */
const CLOCK_WIDTH = 2;

const clock = (ms: number): string => {
  const seconds = ms / MS_PER_SECOND;
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const tenths = Math.floor((seconds - minutes * SECONDS_PER_MINUTE) * TENTHS_PER_SECOND);
  const whole = String(Math.floor(tenths / TENTHS_PER_SECOND));
  return `${String(minutes)}:${Str.padStart(CLOCK_WIDTH, "0")(whole)}.${String(tenths % TENTHS_PER_SECOND)}`;
};

const nameOf = (
  characters: readonly Character[],
  { characterId }: Utterance,
): Option.Option<string> =>
  pipe(
    characters,
    Arr.findFirst((character) => character.characterId === characterId),
    Option.map(({ name }) => name),
  );

const shownObservation = ({ vlmObservation }: Utterance): Option.Option<Schema.Json> =>
  pipe(
    Option.fromNullishOr(vlmObservation),
    Option.map((observation) => pipe(observation, Rec.filter(Predicate.isNotNull))),
  );

/** @hime5 kiridashi.resolver.row-columns */
export const ROW_COLUMNS =
  "[utteranceId, timeRange, rawClusterId, clusterTier, assignedCharName, isOverlapped, vlmObservation, rawTranscript]";

export const dialogueRows = (
  utterances: readonly Utterance[],
  characters: readonly Character[],
): readonly Schema.Json[] =>
  pipe(
    utterances,
    Arr.map((utterance) => [
      utterance.utteranceId,
      `${clock(utterance.startMs)}-${clock(utterance.endMs)}`,
      utterance.rawClusterId,
      utterance.clusterTier,
      pipe(nameOf(characters, utterance), Option.getOrNull),
      utterance.isOverlapped,
      pipe(shownObservation(utterance), Option.getOrNull),
      utterance.rawTranscript,
    ]),
  );

const isUnassigned = ({ characterId, isDiscarded }: Utterance): boolean =>
  Predicate.isNull(characterId) && !isDiscarded;

export const inScope = ({ sceneId }: ResolveScope, utterance: Utterance): boolean =>
  pipe(
    sceneId,
    Option.match({
      onNone: () => true,
      onSome: (id) => utterance.sceneId === id,
    }),
  );

const mustBeNamed = ({ sceneId }: ResolveScope, { clusterTier }: Utterance): boolean =>
  Option.isSome(sceneId) || clusterTier === "MAIN";

export const unassignedIn = (
  scope: ResolveScope,
  { utterances }: VideoText,
): readonly Utterance[] =>
  pipe(
    utterances,
    Arr.filter(isUnassigned),
    Arr.filter((utterance) => inScope(scope, utterance) && mustBeNamed(scope, utterance)),
  );

/** @hime5 kiridashi.resolver.window-query */
export type WindowQuery = Readonly<{
  centerUtteranceId: Option.Option<string>;
  rawClusterId: Option.Option<string>;
  radius: number;
  onlyUnassigned: boolean;
}>;

const around = (
  utterances: readonly Utterance[],
  center: string,
  radius: number,
): readonly Utterance[] =>
  pipe(
    utterances,
    Arr.findFirstIndex(({ utteranceId }) => utteranceId === center),
    Option.match({
      onNone: () => [],
      onSome: (index) =>
        pipe(
          utterances,
          Arr.drop(Math.max(index - radius, ZERO)),
          Arr.take(index + radius + ONE - Math.max(index - radius, ZERO)),
        ),
    }),
  );

export const dialogueWindow = (
  utterances: readonly Utterance[],
  { centerUtteranceId, rawClusterId, radius, onlyUnassigned }: WindowQuery,
): readonly Utterance[] => {
  const isWanted = (utterance: Utterance): boolean =>
    (!onlyUnassigned || isUnassigned(utterance)) &&
    Option.match(rawClusterId, {
      onNone: () => true,
      onSome: (id) => utterance.rawClusterId === id,
    });
  return pipe(
    centerUtteranceId,
    Option.match({
      onNone: () => pipe(utterances, Arr.filter(isWanted), Arr.take(radius + radius + ONE)),
      onSome: (center) => pipe(around(utterances, center, radius), Arr.filter(isWanted)),
    }),
  );
};

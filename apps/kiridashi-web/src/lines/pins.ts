import { ONE, ZERO } from "@kiridashi/studio-schema";
import type { CharacterRecord } from "@kiridashi/studio-schema";
import { Array as Arr, Option, Order, Record as Rec, String as Str, pipe } from "effect";

import type { Ledger } from "./apply-command.ts";
import type { Line } from "./line-filter.ts";

export type Character = typeof CharacterRecord.Type;

/** @hime5 kiridashi-web.lines.pin-count */
export const PIN_COUNT = 9;

/** @hime5 kiridashi-web.lines.free-pin */
const FREE_PIN = "";

/** @hime5 kiridashi-web.lines.pins */
export type Pins = readonly string[];

/** @hime5 kiridashi-web.lines.cast-member */
export type CastMember = Readonly<{
  character: Character;
  lineCount: number;
  pin: Option.Option<number>;
}>;

const countsOf = (lines: readonly Line[]): Readonly<Record<string, number>> =>
  pipe(
    lines,
    Arr.filter(({ isDiscarded }) => !isDiscarded),
    Arr.groupBy(({ characterId }): string => characterId ?? FREE_PIN),
    Rec.map((spoken) => spoken.length),
  );

/** @hime5 kiridashi-web.lines.by-line-count */
const BY_LINE_COUNT = pipe(
  Order.Number,
  Order.mapInput(({ lineCount }: CastMember) => -lineCount),
);

/** @hime5 kiridashi-web.lines.by-pin */
const BY_PIN = pipe(
  Order.Number,
  Order.mapInput(({ pin }: CastMember) =>
    pipe(
      pin,
      Option.getOrElse(() => PIN_COUNT + ONE),
    ),
  ),
);

/** @stability experimental */
export const castOf = ({ characters, utterances }: Ledger, pins: Pins): readonly CastMember[] => {
  const counts = countsOf(utterances);
  return pipe(
    characters,
    Arr.map((character) => ({
      character,
      lineCount: pipe(
        Rec.get(counts, character.characterId),
        Option.getOrElse(() => ZERO),
      ),
      pin: pipe(
        pins,
        Arr.findFirstIndex((pinned) => pinned === character.characterId),
        Option.map((at) => at + ONE),
      ),
    })),
    Arr.sortBy(BY_PIN, BY_LINE_COUNT),
  );
};

const slotsOf = (pins: Pins, isKept: (characterId: string) => boolean): Pins =>
  Arr.makeBy(PIN_COUNT, (at) =>
    pipe(
      Arr.get(pins, at),
      Option.filter(isKept),
      Option.getOrElse(() => FREE_PIN),
    ),
  );

/** @stability experimental */
export const filledPins = (ledger: Ledger, pins: Pins): Pins => {
  const cast = castOf(ledger, pins);
  const kept = slotsOf(pins, (pinned) =>
    pipe(
      cast,
      Arr.some(({ character }) => character.characterId === pinned),
    ),
  );
  const waiting = pipe(
    cast,
    Arr.filter(({ pin }) => Option.isNone(pin)),
    Arr.map(({ character }) => character.characterId),
  );
  const [, filled] = pipe(
    kept,
    Arr.mapAccum(waiting, (rest: readonly string[], pinned) => {
      if (Str.isNonEmpty(pinned)) {
        return [rest, pinned];
      }
      return [
        pipe(rest, Arr.drop(ONE)),
        pipe(
          Arr.head(rest),
          Option.getOrElse(() => FREE_PIN),
        ),
      ];
    }),
  );
  return filled;
};

/** @stability experimental */
export const withPin = (pins: Pins, characterId: string, digit: number): Pins => {
  const before = pipe(
    pins,
    Arr.findFirstIndex((pinned) => pinned === characterId),
  );
  const replaced = pipe(
    Arr.get(pins, digit - ONE),
    Option.getOrElse(() => FREE_PIN),
  );
  return Arr.makeBy(PIN_COUNT, (at) => {
    if (at === digit - ONE) {
      return characterId;
    }
    if (Option.contains(before, at)) {
      return replaced;
    }
    return pipe(
      Arr.get(pins, at),
      Option.getOrElse(() => FREE_PIN),
    );
  });
};

/** @stability experimental */
export const pinnedAt = (pins: Pins, digit: number): Option.Option<string> =>
  pipe(Arr.get(pins, digit - ONE), Option.filter(Str.isNonEmpty));

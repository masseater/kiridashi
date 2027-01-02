import type { UtteranceRecord } from "@kiridashi/studio-schema";
import { CharacterId } from "@kiridashi/studio-schema";
import { Array as Arr, Schema, String as Str, pipe } from "effect";

export type Line = typeof UtteranceRecord.Type;

/** @hime5 kiridashi-web.lines.sure-confidence */
const SURE_CONFIDENCE = 0.8;

/** @hime5 kiridashi-web.lines.line-filter */
export const LineFilter = Schema.Struct({
  characterIds: Schema.Array(CharacterId),
  search: Schema.String,
  isOverlapHidden: Schema.Boolean,
  isDiscardedShown: Schema.Boolean,
  isOnlyUncertain: Schema.Boolean,
});

/**
 * @hime5 kiridashi-web.lines.open-filter
 * @stability experimental
 */
export const OPEN_FILTER: typeof LineFilter.Type = {
  characterIds: [],
  search: "",
  isOverlapHidden: false,
  isDiscardedShown: false,
  isOnlyUncertain: false,
};

/** @hime5 kiridashi-web.lines.is-same-filter */
const isSameFilter = Schema.toEquivalence(LineFilter);

/** @stability experimental */
export const isOpenFilter = (filter: typeof LineFilter.Type): boolean =>
  isSameFilter(filter, OPEN_FILTER);

const folded = (text: string): string => pipe(text, Str.normalize("NFKC"), Str.toLowerCase);

/** @stability experimental */
export const isUncertain = ({ confidence }: Line): boolean => confidence < SURE_CONFIDENCE;

const isSpokenBy = (line: Line, characterIds: readonly string[]): boolean =>
  Arr.isReadonlyArrayEmpty(characterIds) ||
  pipe(
    characterIds,
    Arr.some((characterId) => characterId === line.characterId),
  );

const says = (line: Line, wanted: string): boolean =>
  Str.isEmpty(wanted) ||
  pipe(folded(line.transcript), Str.includes(wanted)) ||
  pipe(folded(line.rawTranscript), Str.includes(wanted));

const isPutAway = (line: Line, filter: typeof LineFilter.Type): boolean =>
  (line.isDiscarded && !filter.isDiscardedShown) || (line.isOverlapped && filter.isOverlapHidden);

const isLetThrough = (line: Line, filter: typeof LineFilter.Type): boolean =>
  !isPutAway(line, filter) && (!filter.isOnlyUncertain || isUncertain(line));

/** @stability experimental */
export const linesMatching = (
  lines: readonly Line[],
  filter: typeof LineFilter.Type,
): readonly Line[] => {
  const wanted = pipe(folded(filter.search), Str.trim);
  return pipe(
    lines,
    Arr.filter(
      (line) =>
        isLetThrough(line, filter) && isSpokenBy(line, filter.characterIds) && says(line, wanted),
    ),
  );
};

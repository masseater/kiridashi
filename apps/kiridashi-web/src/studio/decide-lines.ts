import { CharacterId, ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Number as Num, Option, Schema, String as Str, pipe } from "effect";

import { OPEN_FILTER } from "#/lines/index.ts";
import type { LineFilter } from "#/lines/index.ts";

import type { MessageOf } from "./studio-message.ts";
import type { Model } from "./studio-model.ts";
import { currentLine, only, overviewTitle, queueOf, sending } from "./studio-state.ts";
import type { Decision, Studio } from "./studio-state.ts";

/** @hime5 kiridashi-web.studio.longest-padding-ms */
const LONGEST_PADDING_MS = 1000;

/** @hime5 kiridashi-web.studio.shortest-padding-ms */
const SHORTEST_PADDING_MS = 0;

/** @hime5 kiridashi-web.studio.padding-range */
const PADDING_RANGE = { minimum: SHORTEST_PADDING_MS, maximum: LONGEST_PADDING_MS } as const;

/** @hime5 kiridashi-web.studio.character-ids-of */
const characterIdsOf = pipe(Schema.Array(CharacterId), Schema.decodeUnknownOption);

const filtered = (model: Model, change: Partial<typeof LineFilter.Type>): Decision =>
  only({ ...model, filter: { ...model.filter, ...change } });

const toggled = <Item>(items: readonly Item[], item: Item): readonly Item[] => {
  const rest = pipe(
    items,
    Arr.filter((other) => other !== item),
  );
  if (rest.length < items.length) {
    return rest;
  }
  return pipe(items, Arr.append(item));
};

const withLine = (
  studio: Studio,
  decide: (line: NonNullable<ReturnType<typeof queueOf>[number]>) => Decision,
): Decision =>
  pipe(currentLine(studio), Option.match({ onNone: () => only(studio.model), onSome: decide }));

const clampedPadding = (padding: number, delta: number): number =>
  pipe(padding + delta, Num.clamp(PADDING_RANGE));

const padded = (studio: Studio, { side, delta }: MessageOf<"AdjustedPadding">): Decision =>
  withLine(studio, ({ utteranceId, padPreMs, padPostMs }) => {
    const head = delta * Number(side === "head");
    return sending(
      { ...studio.model, lineId: Option.some(utteranceId) },
      {
        _tag: "AdjustUtterancePadding",
        utteranceId,
        padPreMs: clampedPadding(padPreMs, head),
        padPostMs: clampedPadding(padPostMs, delta - head),
      },
    );
  });

/**
 * @hime5 kiridashi-web.studio.decide-lines
 * @stability experimental
 */
export const LINES = {
  ToggledCharacter:
    ({ characterId }: MessageOf<"ToggledCharacter">) =>
    ({ model }: Studio): Decision =>
      filtered(model, { characterIds: toggled(model.filter.characterIds, characterId) }),
  PickedCast:
    ({ characterIds }: MessageOf<"PickedCast">) =>
    ({ model }: Studio): Decision =>
      filtered(model, {
        characterIds: pipe(
          characterIdsOf(characterIds),
          Option.getOrElse(() => []),
        ),
      }),
  OpenedCast:
    ({ isOpen }: MessageOf<"OpenedCast">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, isCastOpen: isOpen }),
  EditedSearch:
    ({ value }: MessageOf<"EditedSearch">) =>
    ({ model }: Studio): Decision =>
      filtered(model, { search: value }),
  ToggledFilter:
    ({ key }: MessageOf<"ToggledFilter">) =>
    ({ model }: Studio): Decision =>
      filtered(model, { [key]: !model.filter[key] }),
  ClearedFilter:
    () =>
    ({ model }: Studio): Decision =>
      filtered(model, OPEN_FILTER),
  ClickedEdit:
    () =>
    (studio: Studio): Decision =>
      withLine(studio, ({ utteranceId }) =>
        only({
          ...studio.model,
          lineId: Option.some(utteranceId),
          isEditing: true,
          isPlaying: false,
        }),
      ),
  CommittedTranscript:
    ({ value }: MessageOf<"CommittedTranscript">) =>
    (studio: Studio): Decision =>
      withLine(studio, ({ utteranceId, transcript }) => {
        const model = { ...studio.model, isEditing: false };
        const corrected = Str.trim(value);
        if (Str.isEmpty(corrected) || corrected === transcript) {
          return only(model);
        }
        return sending(model, {
          _tag: "UpdateUtteranceTranscript",
          utteranceId,
          transcript: corrected,
        });
      }),
  CancelledEdit:
    () =>
    ({ model }: Studio): Decision =>
      only({ ...model, isEditing: false }),
  ToggledDiscard:
    () =>
    (studio: Studio): Decision =>
      withLine(studio, ({ utteranceId, isDiscarded }) =>
        sending(
          { ...studio.model, lineId: Option.some(utteranceId) },
          {
            _tag: "ToggleDiscardUtterances",
            utteranceIds: [utteranceId],
            isDiscarded: !isDiscarded,
          },
        ),
      ),
  AdjustedPadding:
    (message: MessageOf<"AdjustedPadding">) =>
    (studio: Studio): Decision =>
      padded(studio, message),
  ClickedZip:
    ({ format }: MessageOf<"ClickedZip">) =>
    (studio: Studio): Decision => {
      const utteranceIds = pipe(
        queueOf(studio),
        Arr.map(({ utteranceId }) => utteranceId),
      );
      if (utteranceIds.length < ONE) {
        return only(studio.model);
      }
      return {
        model: { ...studio.model, isSavingZip: true },
        errands: [
          {
            _tag: "SaveZip",
            request: { utteranceIds, format, includeScript: true },
            fileName: `${overviewTitle(studio)}.zip`,
          },
        ],
      };
    },
  SavedZip:
    () =>
    ({ model }: Studio): Decision =>
      only({ ...model, isSavingZip: false }),
} as const;

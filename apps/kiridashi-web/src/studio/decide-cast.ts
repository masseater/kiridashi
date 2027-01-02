import { CharacterDisplayName, CharacterId, ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Option, Record as Rec, Result, Schema, String as Str, pipe } from "effect";

import { filledPins, pinnedAt, withPin } from "#/lines/index.ts";
import type { Pins } from "#/lines/index.ts";

import type { MessageOf } from "./studio-message.ts";
import type { Model } from "./studio-model.ts";
import {
  neighbour,
  only,
  pinsOf,
  sending,
  standingOn,
  videoIdOf,
  currentLine,
} from "./studio-state.ts";
import type { Decision, Studio } from "./studio-state.ts";

/** @hime5 kiridashi-web.studio.read-name */
const readName = Schema.decodeUnknownResult(CharacterDisplayName);

/** @hime5 kiridashi-web.studio.character-id-of */
const characterIdOf = Schema.decodeUnknownOption(CharacterId);

const keepingPins = (studio: Studio, model: Model, pins: Pins): Decision =>
  pipe(
    videoIdOf(studio),
    Option.match({
      onNone: () => only(model),
      onSome: (videoId) => ({
        model: { ...model, pins: pipe(model.pins, Rec.set(videoId, pins)) },
        errands: [{ _tag: "SavePrefs" as const }],
      }),
    }),
  );

const assigning = (studio: Studio, characterId: typeof CharacterId.Type): Decision =>
  pipe(
    currentLine(studio),
    Option.match({
      onNone: () => only(studio.model),
      onSome: (line) => {
        const next = pipe(
          neighbour(studio, ONE),
          Option.filter(() => studio.model.isAdvancing),
          Option.getOrElse(() => line),
        );
        const stood = { ...studio.model, lineId: Option.some(line.utteranceId) };
        const model = pipe(
          next,
          Option.liftPredicate(({ utteranceId }) => utteranceId !== line.utteranceId),
          Option.match({ onNone: () => stood, onSome: (found) => standingOn(stood, found) }),
        );
        return sending(model, {
          _tag: "ReassignUtterances",
          utteranceIds: [line.utteranceId],
          characterId,
        });
      },
    }),
  );

const mergingOf = (source: string, target: string): Model["merging"] =>
  pipe(
    Option.all({ source: characterIdOf(source), target: characterIdOf(target) }),
    Option.filter((pair) => pair.source !== pair.target),
  );

const renaming = (studio: Studio, { characterId, value }: MessageOf<"CommittedName">): Decision => {
  const model = { ...studio.model, renaming: Option.none() };
  const before = pipe(
    studio.ledger.characters,
    Arr.findFirst((character) => character.characterId === characterId),
    Option.filter(({ name, isProvisionalName }) => isProvisionalName || name !== Str.trim(value)),
  );
  return pipe(
    before,
    Option.match({
      onNone: () => only(model),
      onSome: ({ personaNotes }) =>
        pipe(
          readName(Str.trim(value)),
          Result.match({
            onFailure: ({ message }) => only({ ...studio.model, notice: Option.some(message) }),
            onSuccess: (name) =>
              sending(
                { ...model, notice: Option.none() },
                {
                  _tag: "RenameCharacter",
                  characterId,
                  name,
                  isProvisionalName: false,
                  personaNotes,
                },
              ),
          }),
        ),
    }),
  );
};

/**
 * @hime5 kiridashi-web.studio.decide-cast
 * @stability experimental
 */
export const CAST = {
  ClickedRename:
    ({ characterId }: MessageOf<"ClickedRename">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, renaming: Option.some(characterId) }),
  CommittedName:
    (message: MessageOf<"CommittedName">) =>
    (studio: Studio): Decision =>
      renaming(studio, message),
  CancelledRename:
    () =>
    ({ model }: Studio): Decision =>
      only({ ...model, renaming: Option.none() }),
  ClickedPin:
    ({ characterId }: MessageOf<"ClickedPin">) =>
    ({ model }: Studio): Decision =>
      only({
        ...model,
        pinning: pipe(
          Option.some(characterId),
          Option.filter((chosen) => !Option.contains(model.pinning, chosen)),
        ),
      }),
  DroppedCharacter:
    ({ source, target }: MessageOf<"DroppedCharacter">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, merging: mergingOf(source, target) }),
  ConfirmedMerge:
    () =>
    ({ model }: Studio): Decision =>
      pipe(
        model.merging,
        Option.match({
          onNone: () => only(model),
          onSome: ({ source, target }) =>
            sending(
              {
                ...model,
                merging: Option.none(),
                filter: {
                  ...model.filter,
                  characterIds: pipe(
                    model.filter.characterIds,
                    Arr.filter((characterId) => characterId !== source),
                  ),
                },
              },
              { _tag: "MergeCharacters", sourceCharacterId: source, targetCharacterId: target },
            ),
        }),
      ),
  CancelledMerge:
    () =>
    ({ model }: Studio): Decision =>
      only({ ...model, merging: Option.none() }),
  PressedDigit:
    ({ digit }: MessageOf<"PressedDigit">) =>
    (studio: Studio): Decision => {
      const { model } = studio;
      const pins = pinsOf(studio);
      return pipe(
        model.pinning,
        Option.match({
          onSome: (characterId) =>
            keepingPins(
              studio,
              { ...model, pinning: Option.none() },
              withPin(pins, characterId, digit),
            ),
          onNone: () =>
            pipe(
              pinnedAt(pins, digit),
              Option.flatMap(characterIdOf),
              Option.match({
                onNone: () => only(model),
                onSome: (characterId) => assigning(studio, characterId),
              }),
            ),
        }),
      );
    },
  ReceivedLedger:
    () =>
    (studio: Studio): Decision => {
      const pins = pinsOf(studio);
      const filled = filledPins(studio.ledger, pins);
      if (Arr.join(filled, " ") === Arr.join(pins, " ")) {
        return only(studio.model);
      }
      return keepingPins(studio, studio.model, filled);
    },
  ToggledAdvance:
    () =>
    ({ model }: Studio): Decision => ({
      model: { ...model, isAdvancing: !model.isAdvancing },
      errands: [{ _tag: "SavePrefs" }],
    }),
  RestoredPrefs:
    ({ isAdvancing, pins }: MessageOf<"RestoredPrefs">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, isAdvancing, pins }),
} as const;

import type { StudioCommand } from "@kiridashi/core";
import { Effect, Option, pipe } from "effect";

import {
  atomically,
  deleteCharacter,
  findCharacter,
  moveLines,
  now,
  refreshCentroid,
  saveCharacter,
} from "#/db/index.ts";
import type { Character } from "#/db/index.ts";
import { LedgerError } from "#/ledger-error.ts";

import { publishCast } from "./mutated.ts";

type Command<Tag extends (typeof StudioCommand.Type)["_tag"]> = Extract<
  typeof StudioCommand.Type,
  { readonly _tag: Tag }
>;

/** @stability unstable */
export const renameCharacter = Effect.fn(function* renameCharacter({
  characterId,
  name,
  isProvisionalName,
  personaNotes,
}: Command<"RenameCharacter">) {
  const before = yield* findCharacter(characterId);
  const updatedAt = yield* now;
  yield* saveCharacter({ ...before, name, isProvisionalName, personaNotes, updatedAt });
  yield* publishCast;
});

const merged = (source: Character, target: Character): Character => {
  const isCoreCharacter = source.isCoreCharacter || target.isCoreCharacter;
  return {
    ...target,
    isCoreCharacter,
    scopeVideoId: pipe(
      Option.fromNullOr(target.scopeVideoId),
      Option.filter(() => !isCoreCharacter),
      Option.getOrNull,
    ),
    avatarBlobId: target.avatarBlobId ?? source.avatarBlobId,
  };
};

/** @stability unstable */
export const mergeCharacters = Effect.fn(function* mergeCharacters({
  sourceCharacterId,
  targetCharacterId,
}: Command<"MergeCharacters">) {
  if (sourceCharacterId === targetCharacterId) {
    return yield* LedgerError.make({ message: "同じキャラクターには統合できない" });
  }
  const change = Effect.gen(function* change() {
    const source = yield* findCharacter(sourceCharacterId);
    const target = yield* findCharacter(targetCharacterId);
    yield* saveCharacter(merged(source, target));
    yield* moveLines(sourceCharacterId, targetCharacterId);
    yield* deleteCharacter(sourceCharacterId);
    yield* refreshCentroid(targetCharacterId);
  });
  yield* atomically(change);
  return yield* publishCast;
});

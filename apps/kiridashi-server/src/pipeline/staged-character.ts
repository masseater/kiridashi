import { resolverFailed } from "@kiridashi/resolver";
import type { CharacterId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Ref, pipe } from "effect";

import type { Character } from "#/db/index.ts";

import { blankCharacter } from "./blank-character.ts";
import type { CharacterDraft, ResolveScope, ResolverFailure } from "./resolver-types.ts";
import { draftedCharacter, withCharacter } from "./staged-changes.ts";
import { readVideo } from "./staged-view.ts";
import type { StagedView } from "./staged-view.ts";

/** @stability unstable */
export const saveCharacter = Effect.fn(function* saveCharacter(
  view: StagedView,
  scope: ResolveScope,
  draft: CharacterDraft,
) {
  const { characters } = yield* readVideo(view);
  const findKnown = (
    characterId: typeof CharacterId.Type,
  ): Effect.Effect<Character, ResolverFailure> =>
    Effect.fromOption(
      pipe(
        characters,
        Arr.findFirst((character) => character.characterId === characterId),
      ),
      () => resolverFailed(`登録されていない characterId: ${characterId}`),
    );
  const before = yield* pipe(
    draft.characterId,
    Option.match({ onNone: () => blankCharacter(scope), onSome: findKnown }),
  );
  const character = draftedCharacter(before, draft, scope.videoId);
  yield* Ref.update(view.staged, (changes) =>
    withCharacter(changes, { character, avatarSource: draft.avatarSourceUtteranceId }),
  );
  return character.characterId;
});

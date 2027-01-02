import { CharacterId, ZERO } from "@kiridashi/studio-schema";
import { Effect, Option } from "effect";

import { now } from "#/db/index.ts";
import type { Character } from "#/db/index.ts";
import { newUlid } from "#/ulid.ts";

import type { ResolveScope } from "./resolver-types.ts";

/** @stability unstable */
export const blankCharacter = Effect.fn(function* blankCharacter({ videoId }: ResolveScope) {
  const ulid = yield* newUlid;
  const at = yield* now;
  return {
    characterId: CharacterId.make(`chr_${ulid}`),
    name: "",
    isProvisionalName: true,
    isMainCharacter: true,
    scopeVideoId: videoId,
    avatarBlobId: Option.getOrNull(Option.none()),
    personaNotes: "",
    voiceSampleCount: ZERO,
    createdAt: at,
    updatedAt: at,
  } satisfies Character;
});

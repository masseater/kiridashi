import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Record as Rec, pipe } from "effect";

import { readCharacterVoices, readUtteranceVoices } from "#/db/index.ts";

/** @stability unstable */
export const readVoices = Effect.fn(function* readVoices(videoId: typeof VideoId.Type) {
  const utterances = yield* readUtteranceVoices(videoId);
  const characters = yield* readCharacterVoices(videoId);
  return Rec.fromEntries([
    ...pipe(
      utterances,
      Arr.map(({ utteranceId, voice }) => [utteranceId, voice] as const),
    ),
    ...pipe(
      characters,
      Arr.map(({ characterId, voice }) => [characterId, voice] as const),
    ),
  ]);
});

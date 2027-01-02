import { VoiceClustering, ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Number as Num, Option, Order, Record as Rec, pipe } from "effect";

import type { Character, Utterance, VideoText, Voices } from "./resolver-ledger.ts";

/** @hime5 kiridashi.resolver.high-similarity */
const HIGH_SIMILARITY = 0.82;

/** @hime5 kiridashi.resolver.gray-similarity */
const GRAY_SIMILARITY = 0.65;

/** @hime5 kiridashi.resolver.similarity-digits */
const SIMILARITY_DIGITS = 3;

/** @hime5 kiridashi.resolver.known-voices-shown */
const KNOWN_VOICES_SHOWN = 5;

/** @hime5 kiridashi.resolver.voice */
type Voice = Readonly<Float32Array>;

/** @hime5 kiridashi.resolver.known-voice */
export type KnownVoice = Readonly<{
  characterId: string;
  name: string;
  similarity: number;
  band: string;
  personaNotes: string;
}>;

/** @hime5 kiridashi.resolver.by-similarity */
const BY_SIMILARITY = pipe(
  Order.flip(Order.Number),
  Order.mapInput(({ similarity }: KnownVoice) => similarity),
);

const bandOf = (similarity: number): string => {
  if (similarity >= HIGH_SIMILARITY) {
    return "HIGH";
  }
  if (similarity >= GRAY_SIMILARITY) {
    return "GRAY";
  }
  return "LOW";
};

export const similarityOf = (left: Voice, right: Voice): number =>
  pipe(VoiceClustering.cosineSimilarity(left, right), Num.round(SIMILARITY_DIGITS));

export const clusterVoice = (
  utterances: readonly Utterance[],
  voices: Voices,
  clusterId: string,
): Option.Option<Voice> =>
  pipe(
    utterances,
    Arr.filter(({ rawClusterId }) => rawClusterId === clusterId),
    Arr.flatMapNullishOr(({ utteranceId }) => voices[utteranceId]),
    Arr.map((embedding) => ({ embedding, weight: ONE })),
    VoiceClustering.weightedMean,
  );

export const closestCharacters = (
  voice: Voice,
  characters: readonly Character[],
  voices: Voices,
): readonly KnownVoice[] =>
  pipe(
    characters,
    Arr.flatMap(({ characterId, name, personaNotes }) =>
      pipe(
        Rec.get(voices, characterId),
        Option.map((known) => similarityOf(voice, known)),
        Option.map((similarity) => ({
          characterId,
          name,
          similarity,
          band: bandOf(similarity),
          personaNotes,
        })),
        Option.toArray,
      ),
    ),
    Arr.sortBy(BY_SIMILARITY),
    Arr.take(KNOWN_VOICES_SHOWN),
  );

/** @hime5 kiridashi.resolver.voice-comparison */
export type VoiceComparison = Readonly<{
  targets: readonly string[];
  similarityMatrix: readonly (readonly number[])[];
  closestCharacters: Readonly<Record<string, readonly KnownVoice[]>>;
  withoutVoice: readonly string[];
}>;

export const compareVoices = (
  targetIds: readonly string[],
  { utterances, characters }: VideoText,
  voices: Voices,
): VoiceComparison => {
  const found = pipe(
    targetIds,
    Arr.flatMap((id) =>
      pipe(
        Rec.get(voices, id),
        Option.orElse(() => clusterVoice(utterances, voices, id)),
        Option.map((voice) => ({ id, voice })),
        Option.toArray,
      ),
    ),
  );
  const targets = pipe(
    found,
    Arr.map(({ id }) => id),
  );
  return {
    targets,
    similarityMatrix: pipe(
      found,
      Arr.map(({ voice }) =>
        pipe(
          found,
          Arr.map((other) => similarityOf(voice, other.voice)),
        ),
      ),
    ),
    closestCharacters: Rec.fromEntries(
      pipe(
        found,
        Arr.map(({ id, voice }) => [id, closestCharacters(voice, characters, voices)] as const),
      ),
    ),
    withoutVoice: pipe(targetIds, Arr.difference(targets)),
  };
};

import { ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Number as Num, Option, Order, Record as Rec, pipe } from "effect";

import type { Character, Utterance, VideoText, Voices } from "./resolver-ledger.ts";
import { closestCharacters, clusterVoice, similarityOf } from "./voice-metrics.ts";
import type { KnownVoice } from "./voice-metrics.ts";

/** @hime5 kiridashi.resolver.merge-similarity */
const MERGE_SIMILARITY = 0.72;

/** @hime5 kiridashi.resolver.representative-lines */
const REPRESENTATIVE_LINES = 5;

/** @hime5 kiridashi.resolver.frequent-sights */
const FREQUENT_SIGHTS = 5;

/** @hime5 kiridashi.resolver.ms-per-second-in-brief */
const MS_PER_SECOND = 1000;

/** @hime5 kiridashi.resolver.sight */
type Sight = Readonly<{ text: string; count: number }>;

/** @hime5 kiridashi.resolver.cluster-brief */
export type ClusterBrief = Readonly<{
  rawClusterId: string;
  lineCount: number;
  speechSeconds: number;
  representativeLines: readonly string[];
  nameplates: readonly Sight[];
  appearances: readonly Sight[];
  knownVoices: readonly KnownVoice[];
}>;

/** @hime5 kiridashi.resolver.merge-candidate */
type MergeCandidate = Readonly<{ clusters: readonly [string, string]; similarity: number }>;

/** @hime5 kiridashi.resolver.cast-brief */
export type CastBrief = Readonly<{
  clusters: readonly ClusterBrief[];
  mergeCandidates: readonly MergeCandidate[];
}>;

const durationOf = ({ startMs, endMs }: Utterance): number => endMs - startMs;

/** @hime5 kiridashi.resolver.longest-first */
const LONGEST_FIRST = pipe(Order.flip(Order.Number), Order.mapInput(durationOf));

/** @hime5 kiridashi.resolver.most-frequent-first */
const MOST_FREQUENT_FIRST = pipe(
  Order.flip(Order.Number),
  Order.mapInput(({ count }: Sight) => count),
);

type Seen = NonNullable<Utterance["vlmObservation"]>;

const frequent = (
  lines: readonly Utterance[],
  textIn: (seen: Seen) => string | null,
): readonly Sight[] =>
  pipe(
    lines,
    Arr.flatMapNullishOr(({ vlmObservation }) => vlmObservation),
    Arr.flatMapNullishOr(textIn),
    Arr.groupBy((text) => text),
    Rec.toEntries,
    Arr.map(([text, same]) => ({ text, count: Arr.length(same) })),
    Arr.sortBy(MOST_FREQUENT_FIRST),
    Arr.take(FREQUENT_SIGHTS),
  );

const representativeLines = (members: readonly Utterance[]): readonly string[] =>
  pipe(
    members,
    Arr.filter(({ isOverlapped }) => !isOverlapped),
    Arr.sortBy(LONGEST_FIRST),
    Arr.take(REPRESENTATIVE_LINES),
    Arr.map(({ rawTranscript }) => rawTranscript),
  );

/** @hime5 kiridashi.resolver.cluster-with-voice */
type ClusterWithVoice = Readonly<{
  id: string;
  lines: readonly Utterance[];
  voice: Option.Option<Readonly<Float32Array>>;
}>;

const mergeCandidates = (clusters: readonly ClusterWithVoice[]): readonly MergeCandidate[] => {
  const heard = pipe(
    clusters,
    Arr.flatMap(({ id, voice }) =>
      pipe(
        Option.toArray(voice),
        Arr.map((found) => ({ id, voice: found })),
      ),
    ),
  );
  return pipe(
    heard,
    Arr.flatMap((left, index) =>
      pipe(
        heard,
        Arr.drop(index + ONE),
        Arr.map((right) => ({
          clusters: [left.id, right.id] as const,
          similarity: similarityOf(left.voice, right.voice),
        })),
      ),
    ),
    Arr.filter(({ similarity }) => similarity >= MERGE_SIMILARITY),
  );
};

const clusterBrief = (
  { id, lines, voice }: ClusterWithVoice,
  known: readonly Character[],
  voices: Voices,
): ClusterBrief => {
  const speechMs = Num.sumAll(pipe(lines, Arr.map(durationOf)));
  return {
    rawClusterId: id,
    lineCount: Arr.length(lines),
    speechSeconds: Math.round(speechMs / MS_PER_SECOND),
    representativeLines: representativeLines(lines),
    nameplates: frequent(lines, ({ nameplateOcr }) => nameplateOcr),
    appearances: frequent(lines, ({ activeSpeakerVisual }) => activeSpeakerVisual),
    knownVoices: pipe(
      Option.toArray(voice),
      Arr.flatMap((found) => closestCharacters(found, known, voices)),
    ),
  };
};

const mainClusters = (
  utterances: readonly Utterance[],
  voices: Voices,
): readonly ClusterWithVoice[] =>
  pipe(
    utterances,
    Arr.filter(({ clusterTier, isDiscarded }) => clusterTier === "MAIN" && !isDiscarded),
    Arr.groupBy(({ rawClusterId }) => rawClusterId ?? ""),
    Rec.toEntries,
    Arr.map(([id, lines]) => ({ id, lines, voice: clusterVoice(utterances, voices, id) })),
  );

export const castBrief = ({ utterances, characters }: VideoText, voices: Voices): CastBrief => {
  const known = pipe(
    characters,
    Arr.filter(({ isMainCharacter }) => isMainCharacter),
  );
  const clusters = mainClusters(utterances, voices);
  return {
    clusters: pipe(
      clusters,
      Arr.map((cluster) => clusterBrief(cluster, known, voices)),
    ),
    mergeCandidates: mergeCandidates(clusters),
  };
};

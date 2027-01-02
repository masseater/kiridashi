import {
  Array as Arr,
  Boolean as Bool,
  Graph,
  HashMap,
  Number as Num,
  Option,
  Order,
  String as Str,
  pipe,
} from "effect";

import type { AssignmentSource, ClusterTier } from "./domain-schema.ts";
import { INDEX_WIDTH, ONE, ZERO } from "./numbers.ts";

/** @hime5 kiridashi.voice.weighted-voice */
type WeightedVoice = Readonly<{ embedding: Readonly<Float32Array>; weight: number }>;

export const dot = (left: Readonly<Float32Array>, right: Readonly<Float32Array>): number =>
  left.reduce((sum, value, index) => sum + value * (right[index] ?? ZERO), ZERO);

export const normalizeVoice = (vector: Readonly<Float32Array>): Float32Array => {
  const norm = Math.hypot(...vector) || Number.MIN_VALUE;
  return vector.map((value) => value / norm);
};

export const cosineSimilarity = (
  left: Readonly<Float32Array>,
  right: Readonly<Float32Array>,
): number => dot(normalizeVoice(left), normalizeVoice(right));

const sumAt = (samples: readonly WeightedVoice[], dimension: number): number =>
  pipe(
    samples,
    Arr.map(({ embedding, weight }) => weight * (embedding[dimension] ?? ZERO)),
    Num.sumAll,
  );

export const weightedMean = (samples: readonly WeightedVoice[]): Option.Option<Float32Array> =>
  pipe(
    Arr.head(samples),
    Option.map(({ embedding }) =>
      normalizeVoice(embedding.map((_value, dimension) => sumAt(samples, dimension))),
    ),
  );

/** @hime5 kiridashi.voice.same-voice-similarity */
const SAME_VOICE_SIMILARITY = 0.78;

/** @hime5 kiridashi.voice.outlier-similarity */
const OUTLIER_SIMILARITY = 0.68;

/** @hime5 kiridashi.voice.pure-utterance-ms */
const PURE_UTTERANCE_MS = 1000;

/** @hime5 kiridashi.voice.main-utterances */
const MAIN_UTTERANCES = 6;

/** @hime5 kiridashi.voice.multi-scene-main-utterances */
const MULTI_SCENE_MAIN_UTTERANCES = 3;

/** @hime5 kiridashi.voice.multi-scene-count */
const MULTI_SCENE_COUNT = 2;

/** @hime5 kiridashi.voice.clusterable-utterance */
export type ClusterableUtterance = Readonly<{
  utteranceId: string;
  sceneId: string;
  startMs: number;
  endMs: number;
  isOverlapped: boolean;
  embedding: Readonly<Float32Array>;
}>;

/** @hime5 kiridashi.voice.voice-cluster */
export type VoiceCluster = Readonly<{
  clusterId: string;
  tier: typeof ClusterTier.Type;
  centroid: Readonly<Float32Array>;
}>;

/** @hime5 kiridashi.voice.cluster-assignment */
export type ClusterAssignment = Readonly<{
  utteranceId: string;
  rawClusterId: Option.Option<string>;
  clusterTier: typeof ClusterTier.Type;
  centroidSimilarity: number;
}>;

/** @hime5 kiridashi.voice.voice-clusters */
export type VoiceClusters = Readonly<{
  clusters: readonly VoiceCluster[];
  assignments: readonly ClusterAssignment[];
}>;

/** @hime5 kiridashi.voice.members */
type Members = readonly ClusterableUtterance[];

/** @hime5 kiridashi.voice.scored-cluster */
type ScoredCluster = Readonly<{ cluster: VoiceCluster; similarity: number }>;

/** @hime5 kiridashi.voice.by-similarity */
const BY_SIMILARITY = pipe(
  Order.flip(Order.Number),
  Order.mapInput(({ similarity }: ScoredCluster) => similarity),
);

const isPure = ({ isOverlapped, startMs, endMs }: ClusterableUtterance): boolean =>
  !isOverlapped && endMs - startMs >= PURE_UTTERANCE_MS;

const similarPairs = (voices: Members): readonly (readonly [number, number])[] =>
  pipe(
    voices,
    Arr.flatMap(({ embedding }, index) =>
      pipe(
        voices,
        Arr.drop(index + ONE),
        Arr.map((other) => dot(embedding, other.embedding) >= SAME_VOICE_SIMILARITY),
        Arr.flatMap((isSame, offset) =>
          pipe(
            Option.liftPredicate([index, index + ONE + offset] as const, () => isSame),
            Option.toArray,
          ),
        ),
      ),
    ),
  );

const connectedVoices = (voices: Members): readonly Members[] => {
  const graph = Graph.fromSnapshot<ClusterableUtterance, number, "undirected">({
    type: "undirected",
    nodes: pipe(
      voices,
      Arr.map((data, index) => ({ index, data })),
    ),
    edges: pipe(
      similarPairs(voices),
      Arr.map(([source, target], index) => ({ index, source, target, data: ONE })),
    ),
  });
  return pipe(
    Graph.connectedComponents(graph),
    Arr.map((component) =>
      pipe(
        component,
        Arr.flatMap((node) => pipe(graph, Graph.getNode(node), Option.toArray)),
        Arr.sortBy(Order.mapInput(Order.Number, ({ startMs }) => startMs)),
      ),
    ),
  );
};

const tierOf = (members: Members): typeof ClusterTier.Type => {
  const size = Arr.length(members);
  const sceneCount = pipe(
    members,
    Arr.map(({ sceneId }) => sceneId),
    Arr.dedupe,
    Arr.length,
  );
  const spansScenes = sceneCount >= MULTI_SCENE_COUNT && size >= MULTI_SCENE_MAIN_UTTERANCES;
  return Bool.match(size >= MAIN_UTTERANCES || spansScenes, {
    onTrue: () => "MAIN",
    onFalse: () => "LOCAL_MOB",
  });
};

const clusterIdOf = (index: number): string =>
  `clu_${pipe(String(index + ONE), Str.padStart(INDEX_WIDTH, "0"))}`;

const firstStartOf = (members: Members): number =>
  pipe(Arr.head(members), Option.match({ onNone: () => ZERO, onSome: ({ startMs }) => startMs }));

const clusterOf = (members: Members, index: number): VoiceCluster => ({
  clusterId: clusterIdOf(index),
  tier: tierOf(members),
  centroid: pipe(
    members,
    Arr.map(({ embedding }) => ({ embedding, weight: ONE })),
    weightedMean,
    Option.getOrElse(() => new Float32Array()),
  ),
});

const nearestCluster = (
  clusters: readonly VoiceCluster[],
  embedding: Readonly<Float32Array>,
): Option.Option<ScoredCluster> =>
  pipe(
    clusters,
    Arr.map((cluster) => ({ cluster, similarity: dot(embedding, cluster.centroid) })),
    Arr.sortBy(BY_SIMILARITY),
    Arr.head,
    Option.filter(({ similarity }) => similarity >= OUTLIER_SIMILARITY),
  );

const assignmentOf = (
  utteranceId: string,
  scored: Option.Option<ScoredCluster>,
): ClusterAssignment =>
  pipe(
    scored,
    Option.match({
      onNone: () => ({
        utteranceId,
        rawClusterId: Option.none(),
        clusterTier: "OUTLIER",
        centroidSimilarity: ZERO,
      }),
      onSome: ({ cluster, similarity }) => ({
        utteranceId,
        rawClusterId: Option.some(cluster.clusterId),
        clusterTier: cluster.tier,
        centroidSimilarity: similarity,
      }),
    }),
  );

export const clusterVoices = (utterances: Members): VoiceClusters => {
  const voices = pipe(
    utterances,
    Arr.map((utterance) => ({ ...utterance, embedding: normalizeVoice(utterance.embedding) })),
  );
  const groups = pipe(
    voices,
    Arr.filter(isPure),
    connectedVoices,
    Arr.sortBy(Order.mapInput(Order.Number, firstStartOf)),
    Arr.map((members, index) => ({ members, cluster: clusterOf(members, index) })),
  );
  const clusters = pipe(
    groups,
    Arr.map(({ cluster }) => cluster),
  );
  const clusterByUtterance = pipe(
    groups,
    Arr.flatMap(({ members, cluster }) =>
      pipe(
        members,
        Arr.map(({ utteranceId }) => [utteranceId, cluster] as const),
      ),
    ),
    HashMap.fromIterable,
  );
  const scoredOf = ({
    utteranceId,
    embedding,
  }: ClusterableUtterance): Option.Option<ScoredCluster> =>
    pipe(
      HashMap.get(clusterByUtterance, utteranceId),
      Option.map((cluster) => ({ cluster, similarity: dot(embedding, cluster.centroid) })),
      Option.orElse(() => nearestCluster(clusters, embedding)),
    );
  return {
    clusters,
    assignments: pipe(
      voices,
      Arr.map((voice) => assignmentOf(voice.utteranceId, scoredOf(voice))),
    ),
  };
};

/** @hime5 kiridashi.centroid.minimum-ms */
const CENTROID_MINIMUM_MS = 1200;

/** @hime5 kiridashi.centroid.confidence */
const CENTROID_CONFIDENCE = 0.85;

/** @hime5 kiridashi.centroid.user-weight */
const USER_WEIGHT = 3;

/** @hime5 kiridashi.centroid.sample */
export type CentroidSample = Readonly<{
  embedding: Readonly<Float32Array>;
  startMs: number;
  endMs: number;
  isOverlapped: boolean;
  isDiscarded: boolean;
  assignmentSource: typeof AssignmentSource.Type | null;
  confidence: number;
}>;

/** @hime5 kiridashi.centroid.character-voice */
export type CharacterVoice = Readonly<{
  centroid: Option.Option<Float32Array>;
  sampleCount: number;
}>;

const isClean = ({ isOverlapped, isDiscarded, startMs, endMs }: CentroidSample): boolean =>
  !isOverlapped && !isDiscarded && endMs - startMs >= CENTROID_MINIMUM_MS;

const isTrusted = ({ assignmentSource, confidence }: CentroidSample): boolean =>
  assignmentSource === "user" || confidence >= CENTROID_CONFIDENCE;

const weightOf = ({ assignmentSource }: CentroidSample): number =>
  Bool.match(assignmentSource === "user", { onTrue: () => USER_WEIGHT, onFalse: () => ONE });

export const recomputeCharacterCentroid = (samples: readonly CentroidSample[]): CharacterVoice => {
  const accepted = pipe(
    samples,
    Arr.filter((sample) => isClean(sample) && isTrusted(sample)),
    Arr.map((sample) => ({
      embedding: normalizeVoice(sample.embedding),
      weight: weightOf(sample),
    })),
  );
  return { centroid: weightedMean(accepted), sampleCount: Arr.length(accepted) };
};

/** @hime5 kiridashi.studio-schema.voice-clustering */
export const VoiceClustering = {
  dot,
  normalizeVoice,
  cosineSimilarity,
  weightedMean,
  clusterVoices,
  recomputeCharacterCentroid,
};

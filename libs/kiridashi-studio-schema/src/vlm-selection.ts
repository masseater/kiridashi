import { Array as Arr, Boolean as Bool, HashSet, Option, Order, Record as Rec, pipe } from "effect";

import { CLUSTER_TIER } from "./domain-schema.ts";
import type { ClusterTier } from "./domain-schema.ts";
import { ONE, TWO } from "./numbers.ts";
import { BACKEND } from "./routing-schema.ts";
import type { BackendKind, ColabGpuTier } from "./routing-schema.ts";
import { VLM_MODEL } from "./worker-ipc-schema.ts";
import type { VlmModelTier } from "./worker-ipc-schema.ts";

/** @hime5 kiridashi.vlm.main-representatives */
const MAIN_REPRESENTATIVES = 10;

/** @hime5 kiridashi.vlm.mob-representatives */
const MOB_REPRESENTATIVES = 3;

/** @hime5 kiridashi.vlm.short-utterance-ms */
const SHORT_UTTERANCE_MS = 1000;

/** @hime5 kiridashi.vlm.full-coverage-vram-gb */
const FULL_COVERAGE_VRAM_GB = 20;

/** @hime5 kiridashi.vlm.largest-model-vram-gb */
const LARGEST_MODEL_VRAM_GB = 35;

/** @hime5 kiridashi.vlm.overlapped-clarity */
const OVERLAPPED_CLARITY = -1;

/** @hime5 kiridashi.vlm.gpu-vram-gb */
const GPU_VRAM_GB = { A100: 40, L4: 24, T4: 16 } as const satisfies Record<
  typeof ColabGpuTier.Type,
  number
>;

/** @hime5 kiridashi.vlm.selectable-utterance */
export type SelectableUtterance = Readonly<{
  utteranceId: string;
  startMs: number;
  endMs: number;
  isOverlapped: boolean;
  rawClusterId: Option.Option<string>;
  clusterTier: typeof ClusterTier.Type;
  centroidSimilarity: number;
}>;

/** @hime5 kiridashi.vlm.utterances */
type Utterances = readonly SelectableUtterance[];

const durationOf = ({ startMs, endMs }: SelectableUtterance): number => endMs - startMs;

const clarityOf = (utterance: SelectableUtterance): number =>
  Bool.match(utterance.isOverlapped, {
    onTrue: () => OVERLAPPED_CLARITY,
    onFalse: () => utterance.centroidSimilarity * Math.log1p(durationOf(utterance)),
  });

/** @hime5 kiridashi.vlm.by-clarity */
const BY_CLARITY = pipe(Order.flip(Order.Number), Order.mapInput(clarityOf));

const clearest = (members: Utterances, count: number): Utterances =>
  pipe(members, Arr.sortBy(BY_CLARITY), Arr.take(count));

const clearestAcrossTime = (members: Utterances, count: number): Utterances => {
  const size = Arr.length(members);
  return pipe(
    members,
    Arr.map((member, index) => ({ member, period: Math.floor((index * count) / size) })),
    Arr.groupBy(({ period }) => String(period)),
    Rec.values,
    Arr.map((entries) =>
      pipe(
        entries,
        Arr.map(({ member }) => member),
      ),
    ),
    Arr.flatMap((period) => clearest(period, ONE)),
  );
};

const representativesOf = (members: Utterances): Utterances => {
  const isMain = pipe(
    members,
    Arr.some(({ clusterTier }) => clusterTier === "MAIN"),
  );
  return Bool.match(isMain, {
    onTrue: () => clearestAcrossTime(members, MAIN_REPRESENTATIVES),
    onFalse: () => clearest(members, MOB_REPRESENTATIVES),
  });
};

const isHardToTell = (utterance: SelectableUtterance): boolean =>
  utterance.clusterTier === CLUSTER_TIER.outlier ||
  utterance.isOverlapped ||
  durationOf(utterance) < SHORT_UTTERANCE_MS;

const clusterNameOf = ({ rawClusterId }: SelectableUtterance): string =>
  pipe(
    rawClusterId,
    Option.getOrElse(() => ""),
  );

const speakerChanges = (ordered: Utterances): Utterances =>
  pipe(
    ordered,
    Arr.zip(Arr.drop(ordered, ONE)),
    Arr.filter(([before, after]) => clusterNameOf(before) !== clusterNameOf(after)),
    Arr.map(([, after]) => after),
  );

export const coversEveryUtterance = (
  backend: typeof BackendKind.Type,
  gpu: typeof ColabGpuTier.Type,
): boolean => backend === BACKEND.colab && GPU_VRAM_GB[gpu] >= FULL_COVERAGE_VRAM_GB;

export const vlmModelForVram = (vramGb: number): typeof VlmModelTier.Type => {
  if (vramGb >= LARGEST_MODEL_VRAM_GB) {
    return VLM_MODEL.large;
  }
  if (vramGb >= FULL_COVERAGE_VRAM_GB) {
    return VLM_MODEL.medium;
  }
  return VLM_MODEL.small;
};

export const selectForLocalVlm = (utterances: Utterances): HashSet.HashSet<string> => {
  const ordered = pipe(
    utterances,
    Arr.sortBy(Order.mapInput(Order.Number, ({ startMs }) => startMs)),
  );
  const representatives = pipe(
    ordered,
    Arr.filter(({ rawClusterId }) => Option.isSome(rawClusterId)),
    Arr.groupBy(clusterNameOf),
    Rec.values,
    Arr.flatMap(representativesOf),
  );
  return pipe(
    ordered,
    Arr.filter(isHardToTell),
    Arr.appendAll(representatives),
    Arr.appendAll(speakerChanges(ordered)),
    Arr.map(({ utteranceId }) => utteranceId),
    HashSet.fromIterable,
  );
};

/** @hime5 kiridashi.scene.duration-ms */
export const SCENE_DURATION_MS = 600_000;

/** @hime5 kiridashi.scene.silence-ms */
export const SCENE_SILENCE_MS = 3000;

/** @hime5 kiridashi.scene.time-range */
type TimeRange = Readonly<{ startMs: number; endMs: number }>;

const silencesBetween = (islands: readonly TimeRange[]): readonly number[] =>
  pipe(
    islands,
    Arr.zip(Arr.drop(islands, ONE)),
    Arr.filter(([before, after]) => after.startMs - before.endMs >= SCENE_SILENCE_MS),
    Arr.map(([before, after]) => Math.floor((before.endMs + after.startMs) / TWO)),
  );

const nearestSilence = (silences: readonly number[], target: number): Option.Option<number> => {
  const distanceOf = (silence: number): number => Math.abs(silence - target);
  return pipe(
    silences,
    Arr.filter((silence) => distanceOf(silence) < SCENE_DURATION_MS / TWO),
    Arr.sortBy(Order.mapInput(Order.Number, distanceOf)),
    Arr.head,
  );
};

export const alignScenesToSilence = (
  scenes: readonly TimeRange[],
  islands: readonly TimeRange[],
): readonly TimeRange[] => {
  const silences = silencesBetween(islands);
  const boundaryOf = ({ startMs }: TimeRange): number =>
    pipe(
      nearestSilence(silences, startMs),
      Option.getOrElse(() => startMs),
    );
  const boundaries = pipe(scenes, Arr.drop(ONE), Arr.map(boundaryOf));
  return pipe(
    scenes,
    Arr.map(({ startMs, endMs }, index) => ({
      startMs: pipe(
        Arr.get(boundaries, index - ONE),
        Option.getOrElse(() => startMs),
      ),
      endMs: pipe(
        Arr.get(boundaries, index),
        Option.getOrElse(() => endMs),
      ),
    })),
  );
};

/** @hime5 kiridashi.studio-schema.vlm-selection */
export const VlmSelection = {
  coversEveryUtterance,
  vlmModelForVram,
  selectForLocalVlm,
  alignScenesToSilence,
};

import { expect, it } from "@effect/vitest";
import { Array as Arr, Option, pipe } from "effect";

import { ONE, TWO, ZERO } from "./numbers.ts";
import { clusterVoices, recomputeCharacterCentroid } from "./voice-clustering.ts";
import type { CentroidSample, ClusterableUtterance } from "./voice-clustering.ts";

/** @hime5 kiridashi.clustering.test.dimensions */
const DIMENSIONS = 8;

/** @hime5 kiridashi.clustering.test.long-ms */
const LONG_MS = 2000;

/** @hime5 kiridashi.clustering.test.short-ms */
const SHORT_MS = 400;

/** @hime5 kiridashi.clustering.test.spacing-ms */
const SPACING_MS = 10_000;

/** @hime5 kiridashi.clustering.test.main-lines */
const MAIN_LINES = 6;

/** @hime5 kiridashi.clustering.test.mob-lines */
const MOB_LINES = 3;

/** @hime5 kiridashi.clustering.test.leaning */
const LEANING = 0.5;

/** @hime5 kiridashi.clustering.test.trusted */
const TRUSTED = 0.9;

/** @hime5 kiridashi.clustering.test.user-share */
const USER_SHARE = 3;

const voiceOf = (axis: number, lean: number): Float32Array =>
  Float32Array.from({ length: DIMENSIONS }, (_value, index) => {
    if (index === axis) {
      return ONE;
    }
    return Number(index === axis + ONE) * lean;
  });

const lineOf = (
  utteranceId: string,
  overrides: Partial<ClusterableUtterance>,
): ClusterableUtterance => ({
  utteranceId,
  sceneId: "scene-1",
  startMs: ZERO,
  endMs: LONG_MS,
  isOverlapped: false,
  embedding: voiceOf(ZERO, ZERO),
  ...overrides,
});

const linesOf = (
  prefix: string,
  count: number,
  overrides: Partial<ClusterableUtterance>,
): readonly ClusterableUtterance[] =>
  Arr.makeBy(count, (index) =>
    lineOf(`${prefix}-${index}`, {
      startMs: index * SPACING_MS,
      endMs: index * SPACING_MS + LONG_MS,
      ...overrides,
    }),
  );

const tierOf = (utterances: readonly ClusterableUtterance[], utteranceId: string): string =>
  pipe(
    clusterVoices(utterances).assignments,
    Arr.findFirst((assignment) => assignment.utteranceId === utteranceId),
    Option.match({ onNone: () => "", onSome: ({ clusterTier }) => clusterTier }),
  );

const spoken = (
  embedding: Readonly<Float32Array>,
  overrides: Partial<CentroidSample>,
): CentroidSample => ({
  embedding,
  startMs: ZERO,
  endMs: LONG_MS,
  isOverlapped: false,
  isDiscarded: false,
  assignmentSource: "agent",
  confidence: TRUSTED,
  ...overrides,
});

it("keeps a voice heard in one scene out of the main characters", () => {
  const utterances = [
    ...linesOf("lead", MAIN_LINES, {}),
    ...linesOf("mob", MOB_LINES, { embedding: voiceOf(TWO, ZERO) }),
  ];

  expect(tierOf(utterances, "lead-0")).toBe("MAIN");
  expect(tierOf(utterances, "mob-0")).toBe("LOCAL_MOB");
});

it("promotes a voice that returns in a second scene", () => {
  const [first, ...rest] = linesOf("guest", MOB_LINES, {});
  const utterances = [lineOf("guest-0", { ...first, sceneId: "scene-2" }), ...rest];

  expect(tierOf(utterances, "guest-0")).toBe("MAIN");
});

it("attaches short lines to the nearest voice and leaves strangers out", () => {
  const utterances = [
    ...linesOf("lead", MAIN_LINES, {}),
    lineOf("near", { endMs: SHORT_MS, embedding: voiceOf(ZERO, LEANING) }),
    lineOf("far", { endMs: SHORT_MS, embedding: voiceOf(TWO, ZERO) }),
  ];

  expect(tierOf(utterances, "near")).toBe("MAIN");
  expect(tierOf(utterances, "far")).toBe("OUTLIER");
});

it("forgets a wrongly assigned line once a person moves it", () => {
  const own = [
    spoken(voiceOf(ZERO, ZERO), {}),
    spoken(voiceOf(ZERO, LEANING), { assignmentSource: "user" }),
  ];
  const wrong = spoken(voiceOf(TWO, ZERO), {});
  const polluted = recomputeCharacterCentroid([...own, wrong]);
  const before = recomputeCharacterCentroid(own);
  const moved = recomputeCharacterCentroid(
    pipe(
      [...own, wrong],
      Arr.filter((sample) => sample !== wrong),
    ),
  );

  expect(polluted.centroid).not.toStrictEqual(before.centroid);
  expect(moved).toStrictEqual(before);
});

it("weighs a line that a person assigned three times", () => {
  const agent = spoken(voiceOf(ZERO, ZERO), {});
  const person = spoken(voiceOf(TWO, ZERO), { assignmentSource: "user" });
  const ratio = pipe(
    recomputeCharacterCentroid([agent, person]).centroid,
    Option.map((centroid) => (centroid[TWO] ?? ZERO) / (centroid[ZERO] ?? ZERO)),
    Option.getOrElse(() => ZERO),
  );

  expect(ratio).toBeCloseTo(USER_SHARE);
});

it("learns no voice from overlapped, discarded, short or unsure lines", () => {
  const voice = voiceOf(ZERO, ZERO);
  const rejected = [
    spoken(voice, { isOverlapped: true }),
    spoken(voice, { isDiscarded: true }),
    spoken(voice, { endMs: SHORT_MS }),
    spoken(voice, { confidence: LEANING }),
  ];

  expect(recomputeCharacterCentroid(rejected)).toStrictEqual({
    centroid: Option.none(),
    sampleCount: ZERO,
  });
});

import { expect, it } from "@effect/vitest";
import { Array as Arr, HashSet, Option, Schema, pipe } from "effect";

import { exportFilename } from "./export-filename.ts";
import { CharacterDisplayName, PaddingMs } from "./index.ts";
import { ONE, ZERO } from "./numbers.ts";
import { clampPadding } from "./padding-clamp.ts";
import {
  alignScenesToSilence,
  coversEveryUtterance,
  selectForLocalVlm,
  vlmModelForVram,
} from "./vlm-selection.ts";
import type { SelectableUtterance } from "./vlm-selection.ts";

/** @hime5 kiridashi.calculations.test.film-ms */
const FILM_MS = 7_200_000;

/** @hime5 kiridashi.calculations.test.padding-ms */
const PADDING_MS = 1000;

/** @hime5 kiridashi.calculations.test.shortest-clip-ms */
const SHORTEST_CLIP_MS = 50;

/** @hime5 kiridashi.calculations.test.start-ms */
const START_MS = 10_000;

/** @hime5 kiridashi.calculations.test.end-ms */
const END_MS = 11_000;

/** @hime5 kiridashi.calculations.test.neighbours */
const NEIGHBOURS = { prevEndMs: 9900, nextStartMs: 11_101 };

/** @hime5 kiridashi.calculations.test.clamped */
const CLAMPED = { clampedStartMs: 9950, clampedEndMs: 11_051 };

/** @hime5 kiridashi.calculations.test.default-padding */
const DEFAULT_PADDING = { padPreMs: 120, padPostMs: 220, durationMs: FILM_MS };

/** @hime5 kiridashi.calculations.test.core-lines */
const CORE_LINES = 40;

/** @hime5 kiridashi.calculations.test.core-picks */
const CORE_PICKS = 10;

/** @hime5 kiridashi.calculations.test.line-spacing-ms */
const LINE_SPACING_MS = 10_000;

/** @hime5 kiridashi.calculations.test.line-ms */
const LINE_MS = 2000;

/** @hime5 kiridashi.calculations.test.sequence-start-ms */
const SEQUENCE_START_MS = 83_000;

/** @hime5 kiridashi.calculations.test.models */
const MODELS = [
  [Number("40"), "qwen3-vl-30b-a3b-uqff4"],
  [Number("24"), "qwen3-vl-8b-bf16"],
  [Number("16"), "qwen3-vl-4b-uqff4"],
] as const;

/** @hime5 kiridashi.calculations.test.time */
const Time = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(ZERO),
  Schema.isLessThanOrEqualTo(FILM_MS),
);

/** @hime5 kiridashi.calculations.test.line */
const Line = Schema.Struct({
  startMs: Time,
  length: PaddingMs,
  padPreMs: PaddingMs,
  padPostMs: PaddingMs,
  prevEndMs: Schema.NullOr(Time),
  nextStartMs: Schema.NullOr(Time),
});

const lineOf = (index: number, overrides: Partial<SelectableUtterance>): SelectableUtterance => ({
  utteranceId: `line-${index}`,
  startMs: index * LINE_SPACING_MS,
  endMs: index * LINE_SPACING_MS + LINE_MS,
  isOverlapped: false,
  rawClusterId: Option.some("clu_0001"),
  clusterTier: "CORE",
  centroidSimilarity: ONE,
  ...overrides,
});

it("cuts halfway to a neighbouring line", () => {
  expect(
    clampPadding({ ...DEFAULT_PADDING, ...NEIGHBOURS, startMs: START_MS, endMs: END_MS }),
  ).toStrictEqual(CLAMPED);
});

it.prop("never cuts into the line itself or leaves an empty clip", [Line], ([line]) => {
  const endMs = line.startMs + line.length;
  const clip = clampPadding({ ...line, endMs, durationMs: FILM_MS + PADDING_MS });

  expect(clip.clampedStartMs).toBeLessThanOrEqual(line.startMs);
  expect(clip.clampedEndMs).toBeGreaterThanOrEqual(endMs);
  expect(clip.clampedEndMs - clip.clampedStartMs).toBeGreaterThanOrEqual(SHORTEST_CLIP_MS);
});

it("moves a scene boundary to the nearest long silence", () => {
  const scenes = [
    { startMs: 0, endMs: 600_000 },
    { startMs: 600_000, endMs: 900_000 },
  ];
  const islands = [
    { startMs: 0, endMs: 590_000 },
    { startMs: 594_000, endMs: 601_000 },
    { startMs: 602_000, endMs: 890_000 },
  ];

  expect(alignScenesToSilence(scenes, islands)).toStrictEqual([
    { startMs: 0, endMs: 592_000 },
    { startMs: 592_000, endMs: 900_000 },
  ]);
  expect(alignScenesToSilence(scenes, [])).toStrictEqual(scenes);
});

it("shows the local model ten lines spread over a core character", () => {
  const picked = selectForLocalVlm(Arr.makeBy(CORE_LINES, (index) => lineOf(index, {})));

  expect(HashSet.size(picked)).toBe(CORE_PICKS);
});

it("always shows the local model lines that are hard to tell apart", () => {
  const picked = selectForLocalVlm([
    ...Arr.makeBy(CORE_LINES, (index) => lineOf(index, {})),
    lineOf(CORE_LINES, { rawClusterId: Option.none(), clusterTier: "OUTLIER" }),
  ]);

  expect(pipe(picked, HashSet.has(`line-${CORE_LINES}`))).toBe(true);
});

it("reads every line only on a large remote GPU", () => {
  expect(coversEveryUtterance("colab", "L4")).toBe(true);
  expect(coversEveryUtterance("colab", "T4")).toBe(false);
  expect(coversEveryUtterance("local", "A100")).toBe(false);
});

it.each(MODELS)("fits the model to %i GB", (vramGb, model) => {
  expect(vlmModelForVram(vramGb)).toBe(model);
});

it("names an exported file after its character and line", () => {
  expect(
    exportFilename({
      characterName: "佐藤: 健",
      utteranceIndex: 41,
      startMs: SEQUENCE_START_MS,
      transcript: "「待って/くれ?」\n",
      format: "vocal_wav",
    }),
  ).toStrictEqual({ folder: "佐藤 健", file: "0042_0123_「待って くれ 」.wav" });
});

it("keeps names that Windows reserves out of an export", () => {
  expect(
    exportFilename({
      characterName: "CON",
      utteranceIndex: ZERO,
      startMs: ZERO,
      transcript: "...",
      format: "video_mp4",
    }),
  ).toStrictEqual({ folder: "_CON", file: "0001_0000_セリフなし.mp4" });
});

it.each(["SPEAKER_01", "話者 2", "unknown", "  Cluster#3 "])("refuses %s as a name", (name) => {
  expect(Schema.is(CharacterDisplayName)(name)).toBe(false);
});

it.each(["佐藤健", "低い声の刑事"])("accepts %s as a name", (name) => {
  expect(Schema.is(CharacterDisplayName)(name)).toBe(true);
});

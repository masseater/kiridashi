import { Number as Num, Option, pipe } from "effect";

import { TWO, ZERO } from "./numbers.ts";

/** @hime5 kiridashi.padding.default-pre-ms */
export const DEFAULT_PAD_PRE_MS = 120;

/** @hime5 kiridashi.padding.default-post-ms */
export const DEFAULT_PAD_POST_MS = 220;

/** @hime5 kiridashi.padding.minimum-clip-ms */
const MINIMUM_CLIP_MS = 50;

/** @hime5 kiridashi.padding.clamp-input */
type ClampInput = Readonly<{
  startMs: number;
  endMs: number;
  padPreMs: number;
  padPostMs: number;
  durationMs: number;
  prevEndMs: number | null;
  nextStartMs: number | null;
}>;

/** @hime5 kiridashi.padding.clamped-range */
type ClampedRange = Readonly<{ clampedStartMs: number; clampedEndMs: number }>;

const lowerBoundOf = ({ prevEndMs, startMs }: ClampInput): number =>
  pipe(
    Option.fromNullOr(prevEndMs),
    Option.match({
      onNone: () => ZERO,
      onSome: (previous) => Math.floor((Num.min(previous, startMs) + startMs) / TWO),
    }),
  );

const upperBoundOf = ({ nextStartMs, endMs, durationMs }: ClampInput): number =>
  pipe(
    Option.fromNullOr(nextStartMs),
    Option.match({
      onNone: () => durationMs,
      onSome: (next) => Math.ceil((endMs + Num.max(next, endMs)) / TWO),
    }),
  );

export const clampPadding = (input: ClampInput): ClampedRange => {
  const clampedStartMs = Num.max(lowerBoundOf(input), input.startMs - input.padPreMs);
  const paddedEndMs = Num.min(upperBoundOf(input), input.endMs + input.padPostMs);
  return { clampedStartMs, clampedEndMs: Num.max(clampedStartMs + MINIMUM_CLIP_MS, paddedEndMs) };
};

/** @hime5 kiridashi.studio-schema.padding-clamp */
export const PaddingClamp = { clampPadding };

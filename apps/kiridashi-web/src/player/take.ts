import { Schema, Struct } from "effect";

/** @hime5 kiridashi-web.player.take */
export const Take = Schema.Struct({
  lineId: Schema.String,
  startMs: Schema.Finite,
  endMs: Schema.Finite,
  voiceVersion: Schema.String,
  isPlaying: Schema.Boolean,
  isPure: Schema.Boolean,
  round: Schema.Int,
});

export type AnyTake = typeof Take.Type;

const isSameMoment = Schema.toEquivalence(
  Take.mapFields(Struct.pick(["lineId", "startMs", "endMs", "isPlaying", "round"])),
);

/** @stability experimental */
export const isSameTake = (before: AnyTake, after: AnyTake): boolean =>
  isSameMoment(before, after) && (!after.isPure || before.voiceVersion === after.voiceVersion);

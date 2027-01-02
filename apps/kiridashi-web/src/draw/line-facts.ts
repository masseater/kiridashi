import type { ExportFormat } from "@kiridashi/studio-schema";
import { ONE, TWO, ZERO } from "@kiridashi/studio-schema";
import { verbatim } from "@r_masseater/plover";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { CastMember, Line } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import type { AnyTake } from "#/player/index.ts";
import type { Model, Text } from "#/studio/index.ts";

/** @hime5 kiridashi-web.draw.second-ms */
const SECOND_MS = 1000;

/** @hime5 kiridashi-web.draw.sixty */
const SIXTY = 60;

/** @hime5 kiridashi-web.draw.voices */
const VOICES = [
  "voice-1",
  "voice-2",
  "voice-3",
  "voice-4",
  "voice-5",
  "voice-6",
  "voice-7",
  "voice-8",
  "voice-9",
  "voice-rest",
] as const;

export type Voice = (typeof VOICES)[number];

const padded = (value: number): string => pipe(String(value), Str.padStart(TWO, "0"));

/** @stability experimental */
export const clock = (ms: number): Text => {
  const seconds = Math.floor(ms / SECOND_MS);
  const minutes = Math.floor(seconds / SIXTY);
  const parts = [Math.floor(minutes / SIXTY), minutes % SIXTY, seconds % SIXTY];
  return verbatim(pipe(parts, Arr.map(padded), Arr.join(":")));
};

/** @stability experimental */
export const sureness = ({ confidence }: Line): Text => verbatim(confidence.toFixed(TWO));

/** @stability experimental */
export const voiceOf = (member: Option.Option<CastMember>): Voice =>
  pipe(
    member,
    Option.flatMap(({ pin }) => pin),
    Option.flatMap((pin) => Arr.get(VOICES, pin - ONE)),
    Option.getOrElse(() => pipe(VOICES, Arr.lastNonEmpty)),
  );

/** @stability experimental */
export const speakerOf = (cast: readonly CastMember[], line: Line): Option.Option<CastMember> =>
  pipe(
    cast,
    Arr.findFirst(({ character }) => character.characterId === line.characterId),
  );

/** @stability experimental */
export const speakerName = (speaker: Option.Option<CastMember>): Text =>
  pipe(
    speaker,
    Option.match({
      onNone: () => messages.text("unassigned"),
      onSome: ({ character }) => verbatim(character.name),
    }),
  );

/** @stability experimental */
export const isCorrected = ({ transcript, rawTranscript }: Line): boolean =>
  transcript !== rawTranscript && rawTranscript.length > ZERO;

/** @stability experimental */
export const vocalVersion = ({ clampedStartMs, clampedEndMs, vocalReady }: Line): string =>
  `${clampedStartMs}-${clampedEndMs}-${vocalReady}`;

/** @stability experimental */
export const vocalUrl = (line: Line): string =>
  `/api/utterances/${line.utteranceId}/vocal?v=${vocalVersion(line)}`;

/** @stability experimental */
export const thumbUrl = (line: Line): string =>
  `/api/utterances/${line.utteranceId}/thumb?v=${vocalVersion(line)}`;

/** @stability experimental */
export const exportUrl = (line: Line, format: typeof ExportFormat.Type): string =>
  `/api/utterances/${line.utteranceId}/export?format=${format}`;

/** @stability experimental */
export const takeOf = ({ isPlaying, isPure, round }: Model, line: Line): AnyTake => ({
  lineId: line.utteranceId,
  startMs: line.clampedStartMs,
  endMs: line.clampedEndMs,
  voiceVersion: vocalVersion(line),
  isPlaying,
  isPure,
  round,
});

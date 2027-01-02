import { UtteranceRecord } from "@kiridashi/studio-schema";
import { Effect, Schema, pipe } from "effect";

import type { Utterance } from "#/db/index.ts";

import type { NamedLine } from "./export-names.ts";

/** @hime5 kiridashi.http.script-line */
const ScriptLine = Schema.fromJsonString(
  Schema.Struct({
    file: Schema.String,
    characterName: Schema.String,
    utteranceId: UtteranceRecord.fields.utteranceId,
    startMs: UtteranceRecord.fields.startMs,
    endMs: UtteranceRecord.fields.endMs,
    clampedStartMs: UtteranceRecord.fields.clampedStartMs,
    clampedEndMs: UtteranceRecord.fields.clampedEndMs,
    transcript: Schema.String,
    rawTranscript: Schema.String,
    isOverlapped: Schema.Boolean,
    confidence: UtteranceRecord.fields.confidence,
  }),
);

/** @stability unstable */
export const scriptLine = Effect.fn(function* scriptLine(
  line: Utterance,
  { characterName, path }: NamedLine,
) {
  const json = yield* pipe(
    {
      file: path.file,
      characterName,
      utteranceId: line.utteranceId,
      startMs: line.startMs,
      endMs: line.endMs,
      clampedStartMs: line.clampedStartMs,
      clampedEndMs: line.clampedEndMs,
      transcript: line.transcript,
      rawTranscript: line.rawTranscript,
      isOverlapped: line.isOverlapped,
      confidence: line.confidence,
    },
    Schema.encodeEffect(ScriptLine),
    Effect.orDie,
  );
  return `${json}\n`;
});

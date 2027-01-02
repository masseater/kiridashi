import { UtteranceRecord, VlmObservation, ZERO } from "@kiridashi/studio-schema";
import type { CharacterId, UtteranceId, VideoId, VoiceClustering } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Schema, Struct, pipe } from "effect";
import { SqlClient } from "effect/sql";
import type { Statement } from "effect/sql";

import { encodeRow, now, readAll, readFirst, write } from "./query.ts";
import { bytesOfVoice, voiceFromBytes } from "./voice-blob.ts";
import type { Voice } from "./voice-blob.ts";

export type Utterance = typeof UtteranceRecord.Type;

type Id = typeof UtteranceId.Type;

/** @hime5 kiridashi.db.flags */
const FLAGS = {
  isOverlapped: Schema.BooleanFromBit,
  isDiscarded: Schema.BooleanFromBit,
  vlmRequired: Schema.BooleanFromBit,
  vocalReady: Schema.BooleanFromBit,
  thumbReady: Schema.BooleanFromBit,
  clipCacheReady: Schema.BooleanFromBit,
};

/** @hime5 kiridashi.db.utterance-row */
const UtteranceRow = Schema.Struct({
  ...UtteranceRecord.fields,
  ...FLAGS,
  words: Schema.fromJsonString(UtteranceRecord.fields.words),
  vlmObservation: pipe(VlmObservation, Schema.fromJsonString, Schema.NullOr),
});

/** @hime5 kiridashi.db.new-utterance */
const NewUtterance = Schema.Struct({
  utteranceId: UtteranceRecord.fields.utteranceId,
  videoId: UtteranceRecord.fields.videoId,
  sceneId: UtteranceRecord.fields.sceneId,
  utteranceIndex: UtteranceRecord.fields.utteranceIndex,
  startMs: UtteranceRecord.fields.startMs,
  endMs: UtteranceRecord.fields.endMs,
  clampedStartMs: UtteranceRecord.fields.clampedStartMs,
  clampedEndMs: UtteranceRecord.fields.clampedEndMs,
  rawTranscript: Schema.String,
  transcript: Schema.String,
  wordsJson: Schema.fromJsonString(UtteranceRecord.fields.words),
});

/** @stability unstable */
export const insertUtterance = Effect.fn(function* insertUtterance(
  utterance: typeof NewUtterance.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  const row = yield* encodeRow(NewUtterance, utterance);
  yield* write(sql`INSERT INTO utterances ${sql.insert({ ...row, updatedAt })}`);
});

const selectWhere = Effect.fn(function* selectWhere(condition: Statement.Fragment) {
  const sql = yield* SqlClient.SqlClient;
  return yield* readAll(
    UtteranceRow,
    sql`SELECT *, words_json AS words, vlm_observation_json AS vlm_observation
      FROM utterances WHERE ${condition} ORDER BY start_ms, utterance_index`,
  );
});

/** @stability unstable */
export const listUtterances = Effect.fn(function* listUtterances(videoId: typeof VideoId.Type) {
  const sql = yield* SqlClient.SqlClient;
  return yield* selectWhere(sql`video_id = ${videoId}`);
});

/** @stability unstable */
export const readUtterances = Effect.fn(function* readUtterances(ids: readonly Id[]) {
  const sql = yield* SqlClient.SqlClient;
  return yield* selectWhere(sql.in("utterance_id", ids));
});

/** @hime5 kiridashi.db.count-row */
const CountRow = Schema.Struct({ size: Schema.Int });

/** @stability unstable */
export const countUtterances = Effect.fn(function* countUtterances(videoId: typeof VideoId.Type) {
  const sql = yield* SqlClient.SqlClient;
  const row = yield* readFirst(
    CountRow,
    sql`SELECT COUNT(*) AS size FROM utterances WHERE video_id = ${videoId}`,
  );
  return pipe(row, Option.match({ onNone: () => ZERO, onSome: ({ size }) => size }));
});

/** @hime5 kiridashi.db.utterance-change */
const UtteranceChange = Schema.Struct({
  padPreMs: UtteranceRecord.fields.padPreMs,
  padPostMs: UtteranceRecord.fields.padPostMs,
  clampedStartMs: UtteranceRecord.fields.clampedStartMs,
  clampedEndMs: UtteranceRecord.fields.clampedEndMs,
  transcript: Schema.String,
  ...FLAGS,
  vlmObservationJson: Schema.fromJsonString(VlmObservation),
  characterId: UtteranceRecord.fields.characterId,
  assignmentSource: UtteranceRecord.fields.assignmentSource,
  confidence: UtteranceRecord.fields.confidence,
}).mapFields((fields) => pipe(fields, Struct.map(Schema.optionalKey)));

/** @stability unstable */
export const changeUtterance = Effect.fn(function* changeUtterance(
  utteranceId: Id,
  change: typeof UtteranceChange.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  const row = yield* encodeRow(UtteranceChange, change);
  yield* write(
    sql`UPDATE utterances SET ${sql.update({ ...row, updatedAt })} WHERE utterance_id = ${utteranceId}`,
  );
});

/** @stability unstable */
export const moveLines = Effect.fn(function* moveLines(
  from: typeof CharacterId.Type,
  to: typeof CharacterId.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  yield* write(
    sql`UPDATE utterances SET ${sql.update({ characterId: to, updatedAt })} WHERE character_id = ${from}`,
  );
});

/** @stability unstable */
export const saveVoice = Effect.fn(function* saveVoice(
  utteranceId: Id,
  voice: Voice,
  isOverlapped: boolean,
) {
  const sql = yield* SqlClient.SqlClient;
  const change = { voiceEmbedding: bytesOfVoice(voice), embeddingDim: voice.length };
  yield* write(
    sql`UPDATE utterances SET ${sql.update(change)} WHERE utterance_id = ${utteranceId}`,
  );
  yield* changeUtterance(utteranceId, { isOverlapped });
});

/** @stability unstable */
export const saveCluster = Effect.fn(function* saveCluster({
  utteranceId,
  rawClusterId,
  clusterTier,
}: ReturnType<typeof VoiceClustering.clusterVoices>["assignments"][number]) {
  const sql = yield* SqlClient.SqlClient;
  const change = { rawClusterId: Option.getOrNull(rawClusterId), clusterTier };
  yield* write(
    sql`UPDATE utterances SET ${sql.update(change)} WHERE utterance_id = ${utteranceId}`,
  );
});

/** @hime5 kiridashi.db.voice-row */
const VoiceRow = Schema.Struct({
  utteranceId: UtteranceRecord.fields.utteranceId,
  voiceEmbedding: Schema.Uint8Array,
});

/** @stability unstable */
export const readUtteranceVoices = Effect.fn(function* readUtteranceVoices(
  videoId: typeof VideoId.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* readAll(
    VoiceRow,
    sql`SELECT utterance_id, voice_embedding FROM utterances
      WHERE video_id = ${videoId} AND voice_embedding IS NOT NULL ORDER BY start_ms`,
  );
  return pipe(
    rows,
    Arr.map(({ utteranceId, voiceEmbedding }) => ({
      utteranceId,
      voice: voiceFromBytes(voiceEmbedding),
    })),
  );
});

import { VoiceClustering, CharacterRecord, UtteranceRecord } from "@kiridashi/studio-schema";
import type { CharacterId, VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Schema, Struct, pipe } from "effect";
import { SqlClient } from "effect/sql";

import { LedgerError } from "#/ledger-error.ts";

import { encodeRow, now, readAll, readFirst, write } from "./query.ts";
import { bytesOfVoice, voiceFromBytes } from "./voice-blob.ts";

export type Character = typeof CharacterRecord.Type;

type Id = typeof CharacterId.Type;

/** @hime5 kiridashi.db.character-row */
const CharacterRow = Schema.Struct({
  ...CharacterRecord.fields,
  isProvisionalName: Schema.BooleanFromBit,
  isMainCharacter: Schema.BooleanFromBit,
});

/** @stability unstable */
export const saveCharacter = Effect.fn(function* saveCharacter(character: Character) {
  const sql = yield* SqlClient.SqlClient;
  const row = yield* encodeRow(CharacterRow, character);
  yield* write(
    sql`INSERT INTO characters ${sql.insert(row)}
      ON CONFLICT (character_id) DO UPDATE SET ${sql.update(row, ["characterId", "createdAt"])}`,
  );
});

/** @stability unstable */
export const listCharacters = Effect.fn(function* listCharacters(videoId: typeof VideoId.Type) {
  const sql = yield* SqlClient.SqlClient;
  return yield* readAll(
    CharacterRow,
    sql`SELECT * FROM characters
      WHERE is_main_character = 1 OR scope_video_id = ${videoId} ORDER BY created_at, character_id`,
  );
});

/** @stability unstable */
export const findCharacter = Effect.fn(function* findCharacter(characterId: Id) {
  const sql = yield* SqlClient.SqlClient;
  const character = yield* readFirst(
    CharacterRow,
    sql`SELECT * FROM characters WHERE character_id = ${characterId}`,
  );
  return yield* Effect.fromOption(character, () =>
    LedgerError.make({ message: `キャラクターが見つからない: ${characterId}` }),
  );
});

/** @stability unstable */
export const deleteCharacter = Effect.fn(function* deleteCharacter(characterId: Id) {
  const sql = yield* SqlClient.SqlClient;
  yield* write(sql`DELETE FROM characters WHERE character_id = ${characterId}`);
});

/** @hime5 kiridashi.db.centroid-row */
const CentroidRow = Schema.Struct({
  characterId: CharacterRecord.fields.characterId,
  voiceCentroid: Schema.Uint8Array,
});

/** @stability unstable */
export const readCharacterVoices = Effect.fn(function* readCharacterVoices(
  videoId: typeof VideoId.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* readAll(
    CentroidRow,
    sql`SELECT character_id, voice_centroid FROM characters
      WHERE voice_centroid IS NOT NULL AND (is_main_character = 1 OR scope_video_id = ${videoId})`,
  );
  return pipe(
    rows,
    Arr.map(({ characterId, voiceCentroid }) => ({
      characterId,
      voice: voiceFromBytes(voiceCentroid),
    })),
  );
});

/** @hime5 kiridashi.db.sample-row */
const SampleRow = Schema.Struct({
  embedding: Schema.Uint8Array,
  startMs: UtteranceRecord.fields.startMs,
  endMs: UtteranceRecord.fields.endMs,
  isOverlapped: Schema.BooleanFromBit,
  isDiscarded: Schema.BooleanFromBit,
  assignmentSource: UtteranceRecord.fields.assignmentSource,
  confidence: UtteranceRecord.fields.confidence,
});

/** @stability unstable */
export const refreshCentroid = Effect.fn(function* refreshCentroid(characterId: Id) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  const rows = yield* readAll(
    SampleRow,
    sql`SELECT voice_embedding AS embedding, start_ms, end_ms, is_overlapped, is_discarded,
        assignment_source, confidence
      FROM utterances JOIN characters USING (character_id)
      WHERE character_id = ${characterId} AND is_main_character = 1 AND voice_embedding IS NOT NULL
      ORDER BY video_id, start_ms`,
  );
  const { centroid, sampleCount } = VoiceClustering.recomputeCharacterCentroid(
    pipe(
      rows,
      Arr.map(({ embedding, ...facts }) =>
        Struct.assign(facts, { embedding: voiceFromBytes(embedding) }),
      ),
    ),
  );
  const change = {
    voiceCentroid: pipe(
      centroid,
      Option.map((voice) => bytesOfVoice(voice)),
      Option.getOrNull,
    ),
    voiceSampleCount: sampleCount,
    updatedAt,
  };
  yield* write(
    sql`UPDATE characters SET ${sql.update(change)} WHERE character_id = ${characterId}`,
  );
});

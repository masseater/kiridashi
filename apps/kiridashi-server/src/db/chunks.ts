import {
  ChunkId,
  ExecutedBackend,
  NonNegativeMs,
  PipelineChunkRecord,
  StageName,
} from "@kiridashi/studio-schema";
import type { VideoId } from "@kiridashi/studio-schema";
import { Effect, Option, Schema } from "effect";
import { SqlClient } from "effect/sql";

import { newUlid } from "#/ulid.ts";

import { encodeRow, now, readAll, readFirst, write } from "./query.ts";

/** @hime5 kiridashi.db.chunk-row */
const ChunkRow = Schema.Struct({
  ...PipelineChunkRecord.fields,
  payload: Schema.fromJsonString(Schema.Unknown),
});

export type Chunk = typeof PipelineChunkRecord.Type;

export type Stage = typeof StageName.Type;

/** @hime5 kiridashi.db.new-chunk */
export type NewChunk = Readonly<{ chunkKey: string; payload: unknown }>;

/** @hime5 kiridashi.db.payload-row */
const PayloadRow = Schema.Struct({ payloadJson: Schema.fromJsonString(Schema.Unknown) });

/** @stability unstable */
export const insertChunk = Effect.fn(function* insertChunk(
  videoId: typeof VideoId.Type,
  stage: Stage,
  { chunkKey, payload }: NewChunk,
) {
  const sql = yield* SqlClient.SqlClient;
  const ulid = yield* newUlid;
  const updatedAt = yield* now;
  const { payloadJson } = yield* encodeRow(PayloadRow, { payloadJson: payload });
  const row = { chunkId: ChunkId.make(`chk_${ulid}`), videoId, stage, chunkKey, payloadJson };
  yield* write(
    sql`INSERT INTO pipeline_chunks ${sql.insert({ ...row, status: "PENDING", updatedAt })}`,
  );
});

/** @stability unstable */
export const nextChunk = Effect.fn(function* nextChunk(videoId: typeof VideoId.Type, stage: Stage) {
  const sql = yield* SqlClient.SqlClient;
  return yield* readFirst(
    ChunkRow,
    sql`SELECT *, payload_json AS payload FROM pipeline_chunks
      WHERE video_id = ${videoId} AND stage = ${stage} AND status IN ('PENDING', 'FAILED')
      ORDER BY rowid LIMIT 1`,
  );
});

/** @stability unstable */
export const markRunning = Effect.fn(function* markRunning(chunkId: typeof ChunkId.Type) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  yield* write(
    sql`UPDATE pipeline_chunks SET status = 'RUNNING', attempt_count = attempt_count + 1, updated_at = ${updatedAt}
      WHERE chunk_id = ${chunkId}`,
  );
});

/** @stability unstable */
export const markDone = Effect.fn(function* markDone(
  chunkId: typeof ChunkId.Type,
  executedBackend: typeof ExecutedBackend.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  const change = {
    status: "DONE",
    executedBackend,
    lastError: Option.getOrNull(Option.none()),
    updatedAt,
  };
  yield* write(sql`UPDATE pipeline_chunks SET ${sql.update(change)} WHERE chunk_id = ${chunkId}`);
});

/** @stability unstable */
export const markFailed = Effect.fn(function* markFailed(
  chunkId: typeof ChunkId.Type,
  lastError: string,
) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  const change = { status: "FAILED", lastError, updatedAt };
  yield* write(sql`UPDATE pipeline_chunks SET ${sql.update(change)} WHERE chunk_id = ${chunkId}`);
});

/**
 * @stability unstable
 * @hime5 kiridashi-server.db.chunks.rewind-running
 */
export const rewindRunning = Effect.gen(function* rewindRunning() {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  yield* write(
    sql`UPDATE pipeline_chunks SET status = 'PENDING', updated_at = ${updatedAt} WHERE status = 'RUNNING'`,
  );
});

/** @stability unstable */
export const rewindRunningOf = Effect.fn(function* rewindRunningOf(videoId: typeof VideoId.Type) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  yield* write(
    sql`UPDATE pipeline_chunks SET status = 'PENDING', updated_at = ${updatedAt}
      WHERE status = 'RUNNING' AND video_id = ${videoId}`,
  );
});

/** @hime5 kiridashi.db.stage-count */
const StageCount = Schema.Struct({
  stage: StageName,
  completedChunks: NonNegativeMs,
  totalChunks: NonNegativeMs,
  activeBackend: Schema.NullOr(ExecutedBackend),
});

/** @stability unstable */
export const stageCounts = Effect.fn(function* stageCounts(videoId: typeof VideoId.Type) {
  const sql = yield* SqlClient.SqlClient;
  return yield* readAll(
    StageCount,
    sql`SELECT stage, SUM(status = 'DONE') AS completed_chunks, COUNT(*) AS total_chunks,
        (SELECT latest.executed_backend FROM pipeline_chunks AS latest
          WHERE latest.video_id = chunk.video_id AND latest.stage = chunk.stage
            AND latest.executed_backend IS NOT NULL
          ORDER BY latest.rowid DESC LIMIT 1) AS active_backend
      FROM pipeline_chunks AS chunk WHERE video_id = ${videoId}
      GROUP BY stage ORDER BY MIN(rowid)`,
  );
});

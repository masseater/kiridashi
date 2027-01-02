import { Array as Arr, Effect, Record as Rec, Schema, pipe } from "effect";
import { SqlClient } from "effect/sql";

/** @hime5 kiridashi-server.testing.finished-chunk */
const FinishedChunk = Schema.Struct({ chunkId: Schema.String, attemptCount: Schema.Int });

/** @hime5 kiridashi-server.testing.decode-chunks */
const decodeChunks = Schema.decodeUnknownEffect(Schema.Array(FinishedChunk));

/**
 * @hime5 kiridashi-server.testing.finished-chunks
 * @stability unstable
 */
export const finishedChunks = Effect.gen(function* finishedChunks_() {
  const sql = yield* SqlClient.SqlClient;
  const statement = sql`SELECT chunk_id, attempt_count FROM pipeline_chunks WHERE status = 'DONE'`;
  const rows = yield* pipe(statement, Effect.flatMap(decodeChunks));
  return pipe(
    rows,
    Arr.map(({ chunkId, attemptCount }) => [chunkId, attemptCount] as const),
    Rec.fromEntries,
  );
});

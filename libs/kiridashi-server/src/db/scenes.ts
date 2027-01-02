import { IslandId, SceneChunkRecord } from "@kiridashi/studio-schema";
import type { VideoId, SpeechIsland } from "@kiridashi/studio-schema";
import { Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";

import { newUlid } from "#/ulid.ts";

import { encodeRow, readAll, write } from "./query.ts";

/** @hime5 kiridashi.db.scene-row */
const SceneRow = Schema.Struct({
  ...SceneChunkRecord.fields,
  proxyReady: Schema.BooleanFromBit,
});

/** @stability unstable */
export const insertScene = Effect.fn(function* insertScene(scene: typeof SceneRow.Type) {
  const sql = yield* SqlClient.SqlClient;
  const row = yield* encodeRow(SceneRow, scene);
  yield* write(sql`INSERT INTO scene_chunks ${sql.insert(row)}`);
});

/** @stability unstable */
export const listScenes = Effect.fn(function* listScenes(videoId: typeof VideoId.Type) {
  const sql = yield* SqlClient.SqlClient;
  return yield* readAll(
    SceneRow,
    sql`SELECT * FROM scene_chunks WHERE video_id = ${videoId} ORDER BY scene_index`,
  );
});

/** @stability unstable */
export const moveScene = Effect.fn(function* moveScene(
  sceneId: (typeof SceneRow.Type)["sceneId"],
  range: Readonly<{ startMs: number; endMs: number }>,
) {
  const sql = yield* SqlClient.SqlClient;
  yield* write(sql`UPDATE scene_chunks SET ${sql.update(range)} WHERE scene_id = ${sceneId}`);
});

/** @stability unstable */
export const insertIsland = Effect.fn(function* insertIsland(
  videoId: typeof VideoId.Type,
  island: typeof SpeechIsland.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  const ulid = yield* newUlid;
  const islandId = IslandId.make(`isl_${ulid}`);
  yield* write(sql`INSERT INTO vad_islands ${sql.insert({ islandId, videoId, ...island })}`);
});

import { VideoRecord } from "@kiridashi/studio-schema";
import type { Blake3Hex, VideoId, VideoStageStatus } from "@kiridashi/studio-schema";
import { Effect, Option } from "effect";
import { SqlClient } from "effect/sql";

import { LedgerError } from "#/ledger-error.ts";

import { encodeRow, now, readAll, readFirst, write } from "./query.ts";

/** @stability unstable */
export const insertVideo = Effect.fn(function* insertVideo(video: typeof VideoRecord.Type) {
  const sql = yield* SqlClient.SqlClient;
  const row = yield* encodeRow(VideoRecord, video);
  yield* write(sql`INSERT INTO videos ${sql.insert(row)}`);
});

/**
 * @stability unstable
 * @hime5 kiridashi-server.db.videos.list-videos
 */
export const listVideos = Effect.gen(function* listVideos() {
  const sql = yield* SqlClient.SqlClient;
  return yield* readAll(VideoRecord, sql`SELECT * FROM videos ORDER BY created_at, video_id`);
});

/** @stability unstable */
export const findVideo = Effect.fn(function* findVideo(videoId: typeof VideoId.Type) {
  const sql = yield* SqlClient.SqlClient;
  const video = yield* readFirst(
    VideoRecord,
    sql`SELECT * FROM videos WHERE video_id = ${videoId}`,
  );
  return yield* Effect.fromOption(video, () =>
    LedgerError.make({ message: `動画が見つからない: ${videoId}` }),
  );
});

/** @stability unstable */
export const findVideoByFingerprint = Effect.fn(function* findVideoByFingerprint(
  fingerprint: typeof Blake3Hex.Type,
) {
  const sql = yield* SqlClient.SqlClient;
  return yield* readFirst(
    VideoRecord,
    sql`SELECT * FROM videos WHERE content_fingerprint = ${fingerprint}`,
  );
});

/** @stability unstable */
export const moveVideoSource = Effect.fn(function* moveVideoSource(
  videoId: typeof VideoId.Type,
  sourcePath: string,
) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  yield* write(
    sql`UPDATE videos SET ${sql.update({ sourcePath, updatedAt })} WHERE video_id = ${videoId}`,
  );
});

/** @stability unstable */
export const setVideoStatus = Effect.fn(function* setVideoStatus(
  videoId: typeof VideoId.Type,
  stageStatus: typeof VideoStageStatus.Type,
  failure: Option.Option<string> = Option.none(),
) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  const lastError = Option.getOrNull(failure);
  yield* write(
    sql`UPDATE videos SET ${sql.update({ stageStatus, lastError, updatedAt })} WHERE video_id = ${videoId}`,
  );
});

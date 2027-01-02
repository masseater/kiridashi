import { ONE, TWO } from "@kiridashi/studio-schema";
import {
  Array as Arr,
  Effect,
  FileSystem,
  HashMap,
  Option,
  Order,
  Path,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { SqlClient } from "effect/sql";

import { BlobStore } from "#/storage/index.ts";

/** @hime5 kiridashi.testing.ulid-pattern */
const ULID_PATTERN = /(?<ulid>[0-9A-HJKMNP-TV-Z]{26})/gu;

const withoutIds = (text: string): string => {
  const parts = pipe(text, Str.split(ULID_PATTERN));
  const ids = pipe(
    parts,
    Arr.filter((_part, index) => index % TWO === ONE),
    Arr.dedupe,
    Arr.map((id, index) => [id, `#${String(index)}`] as const),
    HashMap.fromIterable,
  );
  return pipe(
    parts,
    Arr.map((part) =>
      pipe(
        HashMap.get(ids, part),
        Option.getOrElse(() => part),
      ),
    ),
    Arr.join(""),
  );
};

/** @hime5 kiridashi-server.testing.ledger-dump.tables */
const tables = Effect.gen(function* tables_() {
  const sql = yield* SqlClient.SqlClient;
  const videos =
    yield* sql`SELECT video_id, source_path, duration_ms, stage_status, last_error FROM videos`;
  const scenes =
    yield* sql`SELECT scene_id, scene_index, start_ms, end_ms, proxy_ready FROM scene_chunks ORDER BY scene_index`;
  const islands =
    yield* sql`SELECT island_index, start_ms, end_ms FROM vad_islands ORDER BY island_index`;
  const utterances =
    yield* sql`SELECT utterance_id, scene_id, utterance_index, start_ms, end_ms, pad_pre_ms,
      pad_post_ms, clamped_start_ms, clamped_end_ms, raw_transcript, transcript, words_json, is_overlapped,
      is_discarded, replace(lower(hex(voice_embedding)), '0', '.') AS voice, embedding_dim, raw_cluster_id, cluster_tier, vlm_required,
      vlm_observation_json, character_id, assignment_source, confidence, vocal_ready, thumb_ready, clip_cache_ready
    FROM utterances ORDER BY utterance_index`;
  const characters =
    yield* sql`SELECT character_id, name, is_provisional_name, is_main_character, scope_video_id,
      avatar_blob_id, persona_notes, replace(lower(hex(voice_centroid)), '0', '.') AS centroid, voice_sample_count
    FROM characters ORDER BY (SELECT MIN(utterance_index) FROM utterances
      WHERE utterances.character_id = characters.character_id), name`;
  const chunks = yield* sql`SELECT stage, chunk_key, payload_json, status FROM pipeline_chunks
    ORDER BY stage, CAST(chunk_key AS INTEGER)`;
  return [videos, scenes, islands, utterances, characters, chunks];
});

/** @hime5 kiridashi-server.testing.ledger-dump.files */
const files = Effect.gen(function* files_() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { root } = yield* BlobStore;
  const names = yield* fs.readDirectory(path.join(root, "blobs"), { recursive: true });
  const contents = yield* Effect.forEach(
    names,
    Effect.fn(function* shown(name) {
      const place = path.join(root, "blobs", name);
      const { type } = yield* fs.stat(place);
      if (type === "Directory") {
        return `${name}/`;
      }
      const text = yield* fs.readFileString(place);
      return `${name}: ${text}`;
    }),
    { concurrency: 1 },
  );
  return contents;
});

/** @hime5 kiridashi.testing.dump-json */
const DumpJson = Schema.fromJsonString(Schema.Unknown);

/**
 * @hime5 kiridashi.testing.ledger-dump
 * @stability unstable
 */
export const ledgerDump = Effect.gen(function* ledgerDump_() {
  const rows = yield* tables;
  const contents = yield* files;
  const tableLines = yield* Effect.forEach(
    Arr.flatten(rows),
    (row) => pipe(row, Schema.encodeEffect(DumpJson)),
    { concurrency: 1 },
  );
  const [named, filed] = pipe(
    withoutIds(Arr.join([...tableLines, ...contents], "\n")),
    Str.split("\n"),
    Arr.splitAt(Arr.length(tableLines)),
  );
  return [...named, ...Arr.sort(filed, Order.String)];
});

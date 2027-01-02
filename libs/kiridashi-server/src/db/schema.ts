import { Effect } from "effect";
import { SqlClient } from "effect/sql";

/** @hime5 kiridashi.db.statements */
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS app_settings (
  singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
  routing_json TEXT NOT NULL,
  colab_gpu_preference TEXT NOT NULL DEFAULT 'A100' CHECK (colab_gpu_preference IN ('A100', 'L4', 'T4')),
  updated_at INTEGER NOT NULL
) STRICT`,
  `CREATE TABLE IF NOT EXISTS videos (
  video_id TEXT PRIMARY KEY,
  content_fingerprint TEXT NOT NULL UNIQUE,
  source_path TEXT NOT NULL,
  title TEXT NOT NULL,
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  fps_num INTEGER NOT NULL,
  fps_den INTEGER NOT NULL,
  stage_status TEXT NOT NULL CHECK (
    stage_status IN (
      'PROBING',
      'SEPARATING',
      'TRANSCRIBING',
      'EMBEDDING',
      'VLM_OBSERVING',
      'RESOLVING_CAST',
      'RESOLVING_SCENES',
      'SLICING',
      'READY',
      'PAUSED',
      'FAILED'
    )
  ),
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT`,
  `CREATE TABLE IF NOT EXISTS characters (
  character_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_provisional_name INTEGER NOT NULL CHECK (is_provisional_name IN (0, 1)),
  is_main_character INTEGER NOT NULL DEFAULT 1 CHECK (is_main_character IN (0, 1)),
  scope_video_id TEXT REFERENCES videos(video_id) ON DELETE CASCADE,
  avatar_blob_id TEXT,
  persona_notes TEXT NOT NULL DEFAULT '',
  voice_centroid BLOB,
  voice_sample_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT`,
  `CREATE INDEX IF NOT EXISTS idx_characters_main ON characters(is_main_character, scope_video_id)`,
  `CREATE TABLE IF NOT EXISTS vad_islands (
  island_id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(video_id) ON DELETE CASCADE,
  island_index INTEGER NOT NULL,
  start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
  UNIQUE (video_id, island_index)
) STRICT`,
  `CREATE TABLE IF NOT EXISTS scene_chunks (
  scene_id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(video_id) ON DELETE CASCADE,
  scene_index INTEGER NOT NULL,
  start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
  proxy_ready INTEGER NOT NULL DEFAULT 0 CHECK (proxy_ready IN (0, 1)),
  UNIQUE (video_id, scene_index)
) STRICT`,
  `CREATE TABLE IF NOT EXISTS utterances (
  utterance_id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(video_id) ON DELETE CASCADE,
  scene_id TEXT NOT NULL REFERENCES scene_chunks(scene_id) ON DELETE CASCADE,
  utterance_index INTEGER NOT NULL,
  start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL CHECK (end_ms > start_ms),
  pad_pre_ms INTEGER NOT NULL DEFAULT 120 CHECK (pad_pre_ms >= 0 AND pad_pre_ms <= 1000),
  pad_post_ms INTEGER NOT NULL DEFAULT 220 CHECK (pad_post_ms >= 0 AND pad_post_ms <= 1000),
  clamped_start_ms INTEGER NOT NULL,
  clamped_end_ms INTEGER NOT NULL CHECK (clamped_end_ms > clamped_start_ms),
  raw_transcript TEXT NOT NULL,
  transcript TEXT NOT NULL,
  words_json TEXT NOT NULL,
  is_overlapped INTEGER NOT NULL DEFAULT 0 CHECK (is_overlapped IN (0, 1)),
  is_discarded INTEGER NOT NULL DEFAULT 0 CHECK (is_discarded IN (0, 1)),
  voice_embedding BLOB,
  embedding_dim INTEGER,
  raw_cluster_id TEXT,
  cluster_tier TEXT CHECK (cluster_tier IN ('MAIN', 'LOCAL_MOB', 'OUTLIER')),
  vlm_required INTEGER NOT NULL DEFAULT 0 CHECK (vlm_required IN (0, 1)),
  vlm_observation_json TEXT,
  character_id TEXT REFERENCES characters(character_id) ON DELETE SET NULL,
  assignment_source TEXT CHECK (assignment_source IN ('agent', 'user')),
  confidence REAL NOT NULL DEFAULT 0.0 CHECK (confidence >= 0.0 AND confidence <= 1.0),
  vocal_ready INTEGER NOT NULL DEFAULT 0 CHECK (vocal_ready IN (0, 1)),
  thumb_ready INTEGER NOT NULL DEFAULT 0 CHECK (thumb_ready IN (0, 1)),
  clip_cache_ready INTEGER NOT NULL DEFAULT 0 CHECK (clip_cache_ready IN (0, 1)),
  updated_at INTEGER NOT NULL,
  UNIQUE (video_id, utterance_index)
) STRICT`,
  `CREATE INDEX IF NOT EXISTS idx_utterances_video_time ON utterances(video_id, start_ms)`,
  `CREATE INDEX IF NOT EXISTS idx_utterances_character ON utterances(character_id, is_discarded, is_overlapped)`,
  `CREATE INDEX IF NOT EXISTS idx_utterances_vlm_pending ON utterances(video_id, vlm_required) WHERE vlm_observation_json IS NULL`,
  `CREATE TABLE IF NOT EXISTS pipeline_chunks (
  chunk_id TEXT PRIMARY KEY,
  video_id TEXT NOT NULL REFERENCES videos(video_id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (
    stage IN ('PROBE', 'SEPARATE', 'TRANSCRIBE', 'EMBED', 'VLM', 'RESOLVE_CAST', 'RESOLVE_SCENE', 'SLICE')
  ),
  chunk_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'RUNNING', 'DONE', 'FAILED')),
  executed_backend TEXT CHECK (executed_backend IN ('local', 'colab', 'claude')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  updated_at INTEGER NOT NULL,
  UNIQUE (video_id, stage, chunk_key)
) STRICT`,
  `CREATE INDEX IF NOT EXISTS idx_pipeline_chunks_resume ON pipeline_chunks(video_id, stage, status)`,
] as const;

/**
 * @hime5 kiridashi.db.create-ledger
 * @stability unstable
 */
export const createLedger = Effect.gen(function* createLedger() {
  const sql = yield* SqlClient.SqlClient;
  yield* Effect.forEach(STATEMENTS, (statement) => sql.unsafe(statement), {
    concurrency: 1,
    discard: true,
  });
});

import { Schema } from "effect";

import {
  AvatarBlobId,
  Blake3Hex,
  CharacterId,
  ChunkId,
  NonNegativeMs,
  PaddingMs,
  PositiveInt,
  SceneId,
  UnitScore,
  UtteranceId,
  VideoId,
} from "./ids.ts";
import { ExecutedBackend, StageName } from "./routing-schema.ts";

/** @hime5 kiridashi.domain.word-timing */
export const WordTiming = Schema.Struct({
  word: Schema.NonEmptyString,
  startMs: NonNegativeMs,
  endMs: NonNegativeMs,
  probability: UnitScore,
}).annotate({ identifier: "WordTiming" });

/** @hime5 kiridashi.domain.vlm-observation */
export const VlmObservation = Schema.Struct({
  nameplateOcr: Schema.NullOr(Schema.String),
  subtitleOcr: Schema.NullOr(Schema.String),
  hasLipMotion: Schema.Boolean,
  activeSpeakerVisual: Schema.NullOr(Schema.String),
  sceneCutChangedMidUtterance: Schema.Boolean,
  matchedAvatarCharacterId: Schema.NullOr(CharacterId),
}).annotate({ identifier: "VlmObservation" });

/** @hime5 kiridashi.domain.assignment-source */
export const AssignmentSource = Schema.Literals(["agent", "user"]);

/** @hime5 kiridashi.domain.cluster-tier */
export const CLUSTER_TIER = { core: "CORE", localMob: "LOCAL_MOB", outlier: "OUTLIER" } as const;

export const ClusterTier = Schema.Literals([
  CLUSTER_TIER.core,
  CLUSTER_TIER.localMob,
  CLUSTER_TIER.outlier,
]);

/** @hime5 kiridashi.domain.video-status */
export const VIDEO_STATUS = {
  probing: "PROBING",
  separating: "SEPARATING",
  transcribing: "TRANSCRIBING",
  embedding: "EMBEDDING",
  vlmObserving: "VLM_OBSERVING",
  resolvingCast: "RESOLVING_CAST",
  resolvingScenes: "RESOLVING_SCENES",
  slicing: "SLICING",
  ready: "READY",
  paused: "PAUSED",
  failed: "FAILED",
} as const;

export const VideoStageStatus = Schema.Literals([
  VIDEO_STATUS.probing,
  VIDEO_STATUS.separating,
  VIDEO_STATUS.transcribing,
  VIDEO_STATUS.embedding,
  VIDEO_STATUS.vlmObserving,
  VIDEO_STATUS.resolvingCast,
  VIDEO_STATUS.resolvingScenes,
  VIDEO_STATUS.slicing,
  VIDEO_STATUS.ready,
  VIDEO_STATUS.paused,
  VIDEO_STATUS.failed,
]);

/** @hime5 kiridashi.domain.video-record */
export const VideoRecord = Schema.Struct({
  videoId: VideoId,
  contentFingerprint: Blake3Hex,
  sourcePath: Schema.NonEmptyString,
  title: Schema.NonEmptyString,
  durationMs: PositiveInt,
  width: PositiveInt,
  height: PositiveInt,
  fpsNum: PositiveInt,
  fpsDen: PositiveInt,
  stageStatus: VideoStageStatus,
  lastError: Schema.NullOr(Schema.String),
  createdAt: NonNegativeMs,
  updatedAt: NonNegativeMs,
});

/** @hime5 kiridashi.domain.character-record */
export const CharacterRecord = Schema.Struct({
  characterId: CharacterId,
  name: Schema.NonEmptyString,
  isProvisionalName: Schema.Boolean,
  isCoreCharacter: Schema.Boolean,
  scopeVideoId: Schema.NullOr(VideoId),
  avatarBlobId: Schema.NullOr(AvatarBlobId),
  personaNotes: Schema.String,
  voiceSampleCount: NonNegativeMs,
  createdAt: NonNegativeMs,
  updatedAt: NonNegativeMs,
});

/** @hime5 kiridashi.domain.scene-chunk-record */
export const SceneChunkRecord = Schema.Struct({
  sceneId: SceneId,
  videoId: VideoId,
  sceneIndex: NonNegativeMs,
  startMs: NonNegativeMs,
  endMs: PositiveInt,
  proxyReady: Schema.Boolean,
});

/** @hime5 kiridashi.domain.utterance-record */
export const UtteranceRecord = Schema.Struct({
  utteranceId: UtteranceId,
  videoId: VideoId,
  sceneId: SceneId,
  utteranceIndex: NonNegativeMs,
  startMs: NonNegativeMs,
  endMs: NonNegativeMs,
  padPreMs: PaddingMs,
  padPostMs: PaddingMs,
  clampedStartMs: NonNegativeMs,
  clampedEndMs: NonNegativeMs,
  rawTranscript: Schema.String,
  transcript: Schema.String,
  words: Schema.Array(WordTiming),
  isOverlapped: Schema.Boolean,
  isDiscarded: Schema.Boolean,
  rawClusterId: Schema.NullOr(Schema.String),
  clusterTier: Schema.NullOr(ClusterTier),
  vlmRequired: Schema.Boolean,
  vlmObservation: Schema.NullOr(VlmObservation),
  characterId: Schema.NullOr(CharacterId),
  assignmentSource: Schema.NullOr(AssignmentSource),
  confidence: UnitScore,
  vocalReady: Schema.Boolean,
  thumbReady: Schema.Boolean,
  clipCacheReady: Schema.Boolean,
});

/** @hime5 kiridashi.domain.chunk-status */
export const ChunkStatus = Schema.Literals(["PENDING", "RUNNING", "DONE", "FAILED"]);

/** @hime5 kiridashi.domain.pipeline-chunk-record */
export const PipelineChunkRecord = Schema.Struct({
  chunkId: ChunkId,
  videoId: VideoId,
  stage: StageName,
  chunkKey: Schema.NonEmptyString,
  payload: Schema.Unknown,
  status: ChunkStatus,
  executedBackend: Schema.NullOr(ExecutedBackend),
  attemptCount: NonNegativeMs,
  lastError: Schema.NullOr(Schema.String),
});

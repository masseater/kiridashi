import { Schema, String as Str } from "effect";

import { CharacterRecord, UtteranceRecord, VideoRecord } from "./domain-schema.ts";
import { CharacterId, NonNegativeMs, PaddingMs, UtteranceId, VideoId } from "./ids.ts";
import { ONE } from "./numbers.ts";
import {
  AppRouting,
  ColabAuthStatus,
  ExecutedBackend,
  GpuStageName,
  StageName,
} from "./routing-schema.ts";

/** @hime5 kiridashi.rpc.character-name-length */
const CHARACTER_NAME_LENGTH = 80;

/** @hime5 kiridashi.rpc.forbidden-character-name-pattern */
export const FORBIDDEN_CHARACTER_NAME_PATTERN =
  /^(?:speaker|cluster|spk|clu|person|char|character|unknown|unnamed|話者|不明|未設定)[\s_#-]*\d*$/iu;

/** @hime5 kiridashi.rpc.character-display-name */
export const CharacterDisplayName = Schema.NonEmptyString.check(
  Schema.isMaxLength(CHARACTER_NAME_LENGTH),
  Schema.makeFilter(
    (name: string) =>
      !FORBIDDEN_CHARACTER_NAME_PATTERN.test(Str.trim(name)) ||
      "記号的な話者IDは禁止されています。本名または外見・声質に基づく具体的な仮名を指定してください。",
  ),
);

/** @hime5 kiridashi.rpc.utterance-selection */
const UtteranceSelection = Schema.Array(UtteranceId).check(Schema.isMinLength(ONE));

/** @hime5 kiridashi.rpc.studio-command */
export const StudioCommand = Schema.Union([
  Schema.TaggedStruct("IngestVideo", { sourcePath: Schema.NonEmptyString }),
  Schema.TaggedStruct("PauseVideoJob", { videoId: VideoId }),
  Schema.TaggedStruct("ResumeVideoJob", { videoId: VideoId }),
  Schema.TaggedStruct("UpdateRoutingConfig", AppRouting.fields),
  Schema.TaggedStruct("ReassignUtterances", {
    utteranceIds: UtteranceSelection,
    characterId: CharacterId,
  }),
  Schema.TaggedStruct("ToggleDiscardUtterances", {
    utteranceIds: UtteranceSelection,
    isDiscarded: Schema.Boolean,
  }),
  Schema.TaggedStruct("UpdateUtteranceTranscript", {
    utteranceId: UtteranceId,
    transcript: Schema.NonEmptyString,
  }),
  Schema.TaggedStruct("AdjustUtterancePadding", {
    utteranceId: UtteranceId,
    padPreMs: PaddingMs,
    padPostMs: PaddingMs,
  }),
  Schema.TaggedStruct("RenameCharacter", {
    characterId: CharacterId,
    name: CharacterDisplayName,
    isProvisionalName: Schema.Boolean,
    personaNotes: Schema.String,
  }),
  Schema.TaggedStruct("MergeCharacters", {
    sourceCharacterId: CharacterId,
    targetCharacterId: CharacterId,
  }),
]);

/** @hime5 kiridashi.rpc.pipeline-sse-event */
export const PipelineSseEvent = Schema.Union([
  Schema.TaggedStruct("JobStageChanged", {
    videoId: VideoId,
    stageStatus: Schema.NonEmptyString,
    completedChunks: NonNegativeMs,
    totalChunks: NonNegativeMs,
    activeBackend: Schema.NullOr(ExecutedBackend),
    detail: Schema.String,
  }),
  Schema.TaggedStruct("BackendFallbackTriggered", {
    videoId: VideoId,
    stage: GpuStageName,
    chunkKey: Schema.NonEmptyString,
    reason: Schema.String,
  }),
  Schema.TaggedStruct("LedgerMutated", {
    videoId: VideoId,
    mutatedScope: Schema.Literals(["characters", "utterances", "both"]),
  }),
]);

/** @hime5 kiridashi.rpc.stage-progress */
export const StageProgress = Schema.Struct({
  stage: StageName,
  completedChunks: NonNegativeMs,
  totalChunks: NonNegativeMs,
  activeBackend: Schema.NullOr(ExecutedBackend),
});

/** @hime5 kiridashi.rpc.video-summary */
export const VideoSummary = Schema.Struct({
  video: VideoRecord,
  stages: Schema.Array(StageProgress),
});

/** @hime5 kiridashi.rpc.studio-overview */
export const StudioOverview = Schema.Struct({
  videos: Schema.Array(VideoSummary),
  settings: AppRouting,
  colab: ColabAuthStatus,
});

/** @hime5 kiridashi.rpc.video-ledger */
export const VideoLedger = Schema.Struct({
  characters: Schema.Array(CharacterRecord),
  utterances: Schema.Array(UtteranceRecord),
});

/** @hime5 kiridashi.rpc.command-rejection */
export const CommandRejection = Schema.Struct({ message: Schema.NonEmptyString });

/** @hime5 kiridashi.rpc.dropped-file */
export const DroppedFile = Schema.Struct({
  name: Schema.NonEmptyString,
  byteLength: NonNegativeMs,
});

/** @hime5 kiridashi.rpc.located-file */
export const LocatedFile = Schema.Struct({ sourcePath: Schema.NullOr(Schema.NonEmptyString) });

/** @hime5 kiridashi.rpc.export-format */
export const EXPORT_FORMAT = { voice: "vocal_wav", movie: "video_mp4" } as const;

export const ExportFormat = Schema.Literals([EXPORT_FORMAT.voice, EXPORT_FORMAT.movie]);

/** @hime5 kiridashi.rpc.export-zip-request */
export const ExportZipRequest = Schema.Struct({
  utteranceIds: UtteranceSelection,
  format: ExportFormat,
  includeScript: Schema.Boolean,
});

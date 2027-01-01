import { Schema } from "effect";

import { VlmObservation, WordTiming } from "./domain-schema.ts";
import {
  Blake3Hex,
  CharacterId,
  NonNegativeMs,
  PositiveInt,
  SceneId,
  UnitScore,
  UtteranceId,
  VideoId,
} from "./ids.ts";
import { ONE, ZERO } from "./numbers.ts";

/** @hime5 kiridashi.ipc.answer-length */
const ANSWER_LENGTH = 200;

/** @hime5 kiridashi.ipc.full-percent */
const FULL_PERCENT = 100;

/** @hime5 kiridashi.ipc.at-least-one */
const AT_LEAST_ONE = Schema.isMinLength(ONE);

/** @hime5 kiridashi.ipc.paths */
const Paths = Schema.Array(Schema.NonEmptyString).check(AT_LEAST_ONE);

/** @hime5 kiridashi.ipc.time-range-fields */
const TIME_RANGE_FIELDS = { startMs: NonNegativeMs, endMs: NonNegativeMs };

/** @hime5 kiridashi.ipc.utterance-span */
export const UtteranceSpan = Schema.Struct({
  utteranceId: UtteranceId,
  ...TIME_RANGE_FIELDS,
}).annotate({ identifier: "UtteranceSpan" });

/** @hime5 kiridashi.ipc.speech-island */
export const SpeechIsland = Schema.Struct({
  islandIndex: NonNegativeMs,
  ...TIME_RANGE_FIELDS,
}).annotate({ identifier: "SpeechIsland" });

/** @hime5 kiridashi.ipc.islands */
const Islands = Schema.Array(SpeechIsland).check(AT_LEAST_ONE);

/** @hime5 kiridashi.ipc.utterance-spans */
const UtteranceSpans = Schema.Array(UtteranceSpan).check(AT_LEAST_ONE);

/** @hime5 kiridashi.ipc.probe-manifest */
export const ProbeManifest = Schema.Struct({
  videoId: VideoId,
  sourcePath: Schema.NonEmptyString,
  workDir: Schema.NonEmptyString,
  targetSceneDurationMs: NonNegativeMs,
}).annotate({ identifier: "ProbeManifest" });

/** @hime5 kiridashi.ipc.probed-scene */
const ProbedScene = Schema.Struct({
  sceneIndex: NonNegativeMs,
  ...TIME_RANGE_FIELDS,
  proxyMp4Path: Schema.NonEmptyString,
  proxyByteLength: NonNegativeMs,
}).annotate({ identifier: "ProbedScene" });

/** @hime5 kiridashi.ipc.probe-result */
export const ProbeResult = Schema.Struct({
  contentFingerprint: Blake3Hex,
  durationMs: NonNegativeMs,
  width: PositiveInt,
  height: PositiveInt,
  fpsNum: PositiveInt,
  fpsDen: PositiveInt,
  audioFlacPath: Schema.NonEmptyString,
  scenes: Schema.Array(ProbedScene),
}).annotate({ identifier: "ProbeResult" });

/** @hime5 kiridashi.ipc.separate-manifest */
export const SeparateManifest = Schema.Union([
  Schema.Struct({
    mode: Schema.Literal("chunk"),
    audioFlacPath: Schema.NonEmptyString,
    chunkStartMs: NonNegativeMs,
    chunkEndMs: NonNegativeMs,
    overlapMs: NonNegativeMs,
    outputChunkFlacPath: Schema.NonEmptyString,
  }),
  Schema.Struct({
    mode: Schema.Literal("merge"),
    orderedChunkFlacPaths: Paths,
    outputVocalsFlacPath: Schema.NonEmptyString,
  }),
]).annotate({ identifier: "SeparateManifest" });

/** @hime5 kiridashi.ipc.separate-result */
export const SeparateResult = Schema.Struct({
  outputFlacPath: Schema.NonEmptyString,
  sampleCount: NonNegativeMs,
}).annotate({ identifier: "SeparateResult" });

/** @hime5 kiridashi.ipc.whisper-variant */
export const WhisperVariant = Schema.Literals([
  "large-v3-turbo-q8_0",
  "large-v3-turbo-f16",
  "kotoba-v2.2",
]).annotate({ identifier: "WhisperVariant" });

/** @hime5 kiridashi.ipc.transcribe-manifest */
export const TranscribeManifest = Schema.Union([
  Schema.Struct({
    mode: Schema.Literal("detect_vad"),
    vocalsFlacPath: Schema.NonEmptyString,
    speechThreshold: UnitScore,
    minSilenceSplitMs: NonNegativeMs,
    sceneSilenceBoundaryMs: NonNegativeMs,
  }),
  Schema.Struct({
    mode: Schema.Literal("asr_islands"),
    vocalsFlacPath: Schema.NonEmptyString,
    modelVariant: WhisperVariant,
    language: Schema.NullOr(Schema.NonEmptyString),
    islands: Islands,
  }),
]).annotate({ identifier: "TranscribeManifest" });

/** @hime5 kiridashi.ipc.detect-vad-result */
export const DetectVadResult = Schema.Struct({
  islands: Schema.Array(SpeechIsland),
}).annotate({ identifier: "DetectVadResult" });

/** @hime5 kiridashi.ipc.transcribed-segment */
export const TranscribedSegment = Schema.Struct({
  ...TIME_RANGE_FIELDS,
  rawTranscript: Schema.String,
  words: Schema.Array(WordTiming),
}).annotate({ identifier: "TranscribedSegment" });

/** @hime5 kiridashi.ipc.transcribe-asr-result */
export const TranscribeAsrResult = Schema.Struct({
  segments: Schema.Array(TranscribedSegment),
}).annotate({ identifier: "TranscribeAsrResult" });

/** @hime5 kiridashi.ipc.embed-manifest */
export const EmbedManifest = Schema.Struct({
  vocalsFlacPath: Schema.NonEmptyString,
  items: UtteranceSpans,
}).annotate({ identifier: "EmbedManifest" });

/** @hime5 kiridashi.ipc.embedded-utterance */
const EmbeddedUtterance = Schema.Struct({
  utteranceId: UtteranceId,
  isOverlapped: Schema.Boolean,
  embeddingF32Base64: Schema.NonEmptyString,
}).annotate({ identifier: "EmbeddedUtterance" });

/** @hime5 kiridashi.ipc.embed-result */
export const EmbedResult = Schema.Struct({
  embeddingDim: PositiveInt,
  items: Schema.Array(EmbeddedUtterance),
}).annotate({ identifier: "EmbedResult" });

/** @hime5 kiridashi.ipc.vlm-model */
export const VLM_MODEL = {
  small: "qwen3-vl-4b-uqff4",
  medium: "qwen3-vl-8b-bf16",
  large: "qwen3-vl-30b-a3b-uqff4",
} as const;

export const VlmModelTier = Schema.Literals([
  VLM_MODEL.small,
  VLM_MODEL.medium,
  VLM_MODEL.large,
]).annotate({ identifier: "VlmModelTier" });

/** @hime5 kiridashi.ipc.avatar-slot */
export const AvatarSlot = Schema.Struct({
  slotNumber: PositiveInt,
  characterId: CharacterId,
  name: Schema.NonEmptyString,
}).annotate({ identifier: "AvatarSlot" });

/** @hime5 kiridashi.ipc.vlm-manifest */
export const VlmManifest = Schema.Struct({
  sceneId: SceneId,
  proxyMp4Path: Schema.NonEmptyString,
  sceneOffsetStartMs: NonNegativeMs,
  modelTier: VlmModelTier,
  referenceAvatarsTileWebpPath: Schema.NullOr(Schema.NonEmptyString),
  referenceAvatarLegend: Schema.Array(AvatarSlot),
  items: UtteranceSpans,
}).annotate({ identifier: "VlmManifest" });

/** @hime5 kiridashi.ipc.observed-utterance */
const ObservedUtterance = Schema.Struct({
  utteranceId: UtteranceId,
  observation: VlmObservation,
}).annotate({ identifier: "ObservedUtterance" });

/** @hime5 kiridashi.ipc.vlm-result */
export const VlmResult = Schema.Struct({
  observations: Schema.Array(ObservedUtterance),
}).annotate({ identifier: "VlmResult" });

/** @hime5 kiridashi.ipc.vlm-question */
export const VlmQuestion = Schema.NonEmptyString.check(Schema.isMaxLength(ANSWER_LENGTH));

/** @hime5 kiridashi.ipc.vlm-ask-manifest */
export const VlmAskManifest = Schema.Struct({
  proxyMp4Path: Schema.NonEmptyString,
  sceneOffsetStartMs: NonNegativeMs,
  modelTier: VlmModelTier,
  target: UtteranceSpan,
  question: VlmQuestion,
}).annotate({ identifier: "VlmAskManifest" });

/** @hime5 kiridashi.ipc.vlm-ask-result */
export const VlmAskResult = Schema.Struct({
  answer: Schema.String.check(Schema.isMaxLength(ANSWER_LENGTH)),
}).annotate({ identifier: "VlmAskResult" });

/** @hime5 kiridashi.ipc.slice-item */
const SliceItem = Schema.Struct({
  utteranceId: UtteranceId,
  clampedStartMs: NonNegativeMs,
  clampedEndMs: NonNegativeMs,
  thumbAtMs: NonNegativeMs,
  outputVocalWavPath: Schema.NullOr(Schema.NonEmptyString),
  outputThumbWebpPath: Schema.NullOr(Schema.NonEmptyString),
}).annotate({ identifier: "SliceItem" });

/** @hime5 kiridashi.ipc.slice-manifest */
export const SliceManifest = Schema.Struct({
  vocalsFlacPath: Schema.NonEmptyString,
  sourcePath: Schema.NonEmptyString,
  fadeMs: NonNegativeMs,
  items: Schema.Array(SliceItem).check(AT_LEAST_ONE),
}).annotate({ identifier: "SliceManifest" });

/** @hime5 kiridashi.ipc.slice-result */
export const SliceResult = Schema.Struct({
  slicedUtteranceIds: Schema.Array(UtteranceId),
}).annotate({ identifier: "SliceResult" });

/** @hime5 kiridashi.ipc.slice-video-manifest */
export const SliceVideoManifest = Schema.Struct({
  sourcePath: Schema.NonEmptyString,
  utteranceId: UtteranceId,
  clampedStartMs: NonNegativeMs,
  clampedEndMs: NonNegativeMs,
  outputClipMp4Path: Schema.NonEmptyString,
}).annotate({ identifier: "SliceVideoManifest" });

/** @hime5 kiridashi.ipc.slice-video-result */
export const SliceVideoResult = Schema.Struct({
  outputClipMp4Path: Schema.NonEmptyString,
  byteLength: NonNegativeMs,
}).annotate({ identifier: "SliceVideoResult" });

/** @hime5 kiridashi.ipc.percent */
const Percent = Schema.Finite.check(
  Schema.isGreaterThanOrEqualTo(ZERO),
  Schema.isLessThanOrEqualTo(FULL_PERCENT),
);

/** @hime5 kiridashi.ipc.worker-stdout-event */
export const WorkerStdoutEvent = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("progress"),
    percent: Percent,
    detail: Schema.String,
  }),
  Schema.Struct({ type: Schema.Literal("result"), payload: Schema.Unknown }),
]).annotate({ identifier: "WorkerStdoutEvent" });

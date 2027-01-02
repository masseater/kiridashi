// @generated from Effect Schema by codegen. Do not edit.

use serde::{Deserialize, Serialize};

pub type CharacterId = String;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AvatarSlot {
    pub slot_number: u64,
    pub character_id: CharacterId,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpeechIsland {
    pub island_index: u64,
    pub start_ms: u64,
    pub end_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DetectVadResult {
    pub islands: Vec<SpeechIsland>,
}

pub type UtteranceId = String;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UtteranceSpan {
    pub utterance_id: UtteranceId,
    pub start_ms: u64,
    pub end_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmbedManifest {
    pub vocals_flac_path: String,
    pub items: Vec<UtteranceSpan>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmbeddedUtterance {
    pub utterance_id: UtteranceId,
    pub is_overlapped: bool,
    pub embedding_f32_base64: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmbedResult {
    pub embedding_dim: u64,
    pub items: Vec<EmbeddedUtterance>,
}

pub type VideoId = String;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeManifest {
    pub video_id: VideoId,
    pub source_path: String,
    pub work_dir: String,
    pub target_scene_duration_ms: u64,
}

pub type Blake3Hex = String;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbedScene {
    pub scene_index: u64,
    pub start_ms: u64,
    pub end_ms: u64,
    pub proxy_mp4_path: String,
    pub proxy_byte_length: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeResult {
    pub content_fingerprint: Blake3Hex,
    pub duration_ms: u64,
    pub width: u64,
    pub height: u64,
    pub fps_num: u64,
    pub fps_den: u64,
    pub audio_flac_path: String,
    pub scenes: Vec<ProbedScene>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "lowercase")]
pub enum SeparateManifest {
    #[serde(rename_all = "camelCase")]
    Chunk {
        audio_flac_path: String,
        chunk_start_ms: u64,
        chunk_end_ms: u64,
        overlap_ms: u64,
        output_chunk_flac_path: String,
    },
    #[serde(rename_all = "camelCase")]
    Merge {
        ordered_chunk_flac_paths: Vec<String>,
        output_vocals_flac_path: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SeparateResult {
    pub output_flac_path: String,
    pub sample_count: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceItem {
    pub utterance_id: UtteranceId,
    pub clamped_start_ms: u64,
    pub clamped_end_ms: u64,
    pub thumb_at_ms: u64,
    pub output_vocal_wav_path: Option<String>,
    pub output_thumb_webp_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceManifest {
    pub vocals_flac_path: String,
    pub source_path: String,
    pub fade_ms: u64,
    pub items: Vec<SliceItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceResult {
    pub sliced_utterance_ids: Vec<UtteranceId>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceVideoManifest {
    pub source_path: String,
    pub utterance_id: UtteranceId,
    pub clamped_start_ms: u64,
    pub clamped_end_ms: u64,
    pub output_clip_mp4_path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceVideoResult {
    pub output_clip_mp4_path: String,
    pub byte_length: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WordTiming {
    pub word: String,
    pub start_ms: u64,
    pub end_ms: u64,
    pub probability: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscribedSegment {
    pub start_ms: u64,
    pub end_ms: u64,
    pub raw_transcript: String,
    pub words: Vec<WordTiming>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TranscribeAsrResult {
    pub segments: Vec<TranscribedSegment>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum WhisperVariant {
    #[serde(rename = "large-v3-turbo-q8_0")]
    LargeV3TurboQ80,
    #[serde(rename = "large-v3-turbo-f16")]
    LargeV3TurboF16,
    #[serde(rename = "kotoba-v2.2")]
    KotobaV22,
}

impl WhisperVariant {
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::LargeV3TurboQ80 => "large-v3-turbo-q8_0",
            Self::LargeV3TurboF16 => "large-v3-turbo-f16",
            Self::KotobaV22 => "kotoba-v2.2",
        }
    }

    #[must_use]
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "large-v3-turbo-q8_0" => Some(Self::LargeV3TurboQ80),
            "large-v3-turbo-f16" => Some(Self::LargeV3TurboF16),
            "kotoba-v2.2" => Some(Self::KotobaV22),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "mode", rename_all = "snake_case")]
pub enum TranscribeManifest {
    #[serde(rename_all = "camelCase")]
    DetectVad {
        vocals_flac_path: String,
        speech_threshold: f64,
        min_silence_split_ms: u64,
        scene_silence_boundary_ms: u64,
    },
    #[serde(rename_all = "camelCase")]
    AsrIslands {
        vocals_flac_path: String,
        model_variant: WhisperVariant,
        language: Option<String>,
        islands: Vec<SpeechIsland>,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum VlmModelTier {
    #[serde(rename = "qwen3-vl-4b-uqff4")]
    Qwen3Vl4bUqff4,
    #[serde(rename = "qwen3-vl-8b-bf16")]
    Qwen3Vl8bBf16,
    #[serde(rename = "qwen3-vl-30b-a3b-uqff4")]
    Qwen3Vl30bA3bUqff4,
}

impl VlmModelTier {
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Qwen3Vl4bUqff4 => "qwen3-vl-4b-uqff4",
            Self::Qwen3Vl8bBf16 => "qwen3-vl-8b-bf16",
            Self::Qwen3Vl30bA3bUqff4 => "qwen3-vl-30b-a3b-uqff4",
        }
    }

    #[must_use]
    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "qwen3-vl-4b-uqff4" => Some(Self::Qwen3Vl4bUqff4),
            "qwen3-vl-8b-bf16" => Some(Self::Qwen3Vl8bBf16),
            "qwen3-vl-30b-a3b-uqff4" => Some(Self::Qwen3Vl30bA3bUqff4),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VlmAskManifest {
    pub proxy_mp4_path: String,
    pub scene_offset_start_ms: u64,
    pub model_tier: VlmModelTier,
    pub target: UtteranceSpan,
    pub question: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VlmAskResult {
    pub answer: String,
}

pub type SceneId = String;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VlmManifest {
    pub scene_id: SceneId,
    pub proxy_mp4_path: String,
    pub scene_offset_start_ms: u64,
    pub model_tier: VlmModelTier,
    pub reference_avatars_tile_webp_path: Option<String>,
    pub reference_avatar_legend: Vec<AvatarSlot>,
    pub items: Vec<UtteranceSpan>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VlmObservation {
    pub nameplate_ocr: Option<String>,
    pub subtitle_ocr: Option<String>,
    pub has_lip_motion: bool,
    pub active_speaker_visual: Option<String>,
    pub scene_cut_changed_mid_utterance: bool,
    pub matched_avatar_character_id: Option<CharacterId>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObservedUtterance {
    pub utterance_id: UtteranceId,
    pub observation: VlmObservation,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VlmResult {
    pub observations: Vec<ObservedUtterance>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum WorkerStdoutEvent {
    Progress { percent: f64, detail: String },
    Result { payload: serde_json::Value },
}

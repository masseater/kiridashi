use std::path::{Path, PathBuf};

use anyhow::{Context, Result, anyhow, ensure};
use image::{DynamicImage, ImageReader};
use mistralrs::{
    Constraint, IsqBits, Model, ModelDType, MultimodalModelBuilder, RequestBuilder,
    TextMessageRole, UqffMultimodalModelBuilder, VideoInput,
};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::runtime::Runtime;

use kiridashi_worker::protocol::{
    AvatarSlot, ObservedUtterance, UtteranceSpan, VlmAskManifest, VlmAskResult, VlmManifest,
    VlmModelTier, VlmObservation, VlmResult,
};

use crate::{
    catalog::{self, ModelSet},
    device::{USES_CUDA, has_largest_gpu},
    media::{self, VideoFacts},
    models,
    progress::progress,
};

const PROXY_FPS: f64 = 4.0;
const MIN_WINDOW_MS: u64 = 1_000;
const MAX_FRAMES: usize = 16;
const OBSERVATION_TOKENS: usize = 512;
const ANSWER_TOKENS: usize = 320;
const ANSWER_CHARACTERS: usize = 200;

const OBSERVE_PROMPT: &str = "\
この映像は、1 つのセリフが話されている区間です。映像に見えるものだけを JSON で答えてください。
nameplateOcr: 画面に出ている人物名のテロップ。無ければ null。
subtitleOcr: 画面に焼き込まれた字幕の文字。無ければ null。
hasLipMotion: 誰かの口が話すように動いていれば true。
activeSpeakerVisual: 口を動かしている人物の位置と、髪、服、眼鏡などの特徴。分からなければ null。
sceneCutChangedMidUtterance: 区間の途中でカットが変わっていれば true。";

struct VisionModel {
    runtime: Runtime,
    model: Model,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Seen {
    nameplate_ocr: Option<String>,
    subtitle_ocr: Option<String>,
    has_lip_motion: bool,
    active_speaker_visual: Option<String>,
    scene_cut_changed_mid_utterance: bool,
    matched_avatar_slot: Option<u64>,
}

const fn set_of(tier: VlmModelTier) -> ModelSet {
    match tier {
        VlmModelTier::Qwen3Vl4bUqff4 => catalog::QWEN_4B,
        VlmModelTier::Qwen3Vl8bBf16 => catalog::QWEN_8B,
        VlmModelTier::Qwen3Vl30bA3bUqff4 => catalog::QWEN_30B,
    }
}

fn builder_for(tier: VlmModelTier) -> Result<MultimodalModelBuilder> {
    let set = set_of(tier);
    let directory = models::resolve_set(&set)?.display().to_string();
    let builder = if set.quantized.is_empty() {
        let builder = MultimodalModelBuilder::new(directory).with_dtype(ModelDType::BF16);
        if has_largest_gpu() {
            builder
        } else {
            builder.with_auto_isq(IsqBits::Eight)
        }
    } else {
        let files = set.quantized.iter().map(PathBuf::from).collect();
        UqffMultimodalModelBuilder::new(directory, files).into_inner()
    };
    Ok(if USES_CUDA {
        builder
    } else {
        builder.with_force_cpu()
    })
}

impl VisionModel {
    fn load(tier: VlmModelTier) -> Result<Self> {
        let builder = builder_for(tier)?;
        let runtime = Runtime::new()?;
        let model = runtime.block_on(builder.build())?;
        Ok(Self { runtime, model })
    }

    fn answer(
        &self,
        prompt: &str,
        images: Vec<DynamicImage>,
        video: VideoInput,
        constraint: Constraint,
        max_tokens: usize,
    ) -> Result<String> {
        let request = RequestBuilder::new()
            .add_multimodal_message(
                TextMessageRole::User,
                prompt,
                images,
                Vec::new(),
                vec![video],
            )
            .set_constraint(constraint)
            .set_deterministic_sampler()
            .set_sampler_max_len(max_tokens);
        let response = self
            .runtime
            .block_on(self.model.send_chat_request(request))?;
        response
            .choices
            .into_iter()
            .next()
            .and_then(|choice| choice.message.content)
            .ok_or_else(|| anyhow!("the vision model gave no answer"))
    }
}

fn observation_schema(slots: &[AvatarSlot]) -> Value {
    let text = json!({ "type": ["string", "null"], "maxLength": 120 });
    let slot = if slots.is_empty() {
        json!({ "type": "null" })
    } else {
        let numbers: Vec<Value> = slots
            .iter()
            .map(|slot| json!(slot.slot_number))
            .chain([Value::Null])
            .collect();
        json!({ "enum": numbers })
    };
    json!({
        "type": "object",
        "properties": {
            "nameplateOcr": text,
            "subtitleOcr": text,
            "hasLipMotion": { "type": "boolean" },
            "activeSpeakerVisual": text,
            "sceneCutChangedMidUtterance": { "type": "boolean" },
            "matchedAvatarSlot": slot,
        },
        "required": [
            "nameplateOcr",
            "subtitleOcr",
            "hasLipMotion",
            "activeSpeakerVisual",
            "sceneCutChangedMidUtterance",
            "matchedAvatarSlot",
        ],
        "additionalProperties": false,
    })
}

fn observe_prompt(slots: &[AvatarSlot]) -> String {
    if slots.is_empty() {
        return format!("{OBSERVE_PROMPT}\nmatchedAvatarSlot: null。");
    }
    let names: Vec<String> = slots
        .iter()
        .map(|slot| format!("{}: {}", slot.slot_number, slot.name))
        .collect();
    format!(
        "{OBSERVE_PROMPT}\nmatchedAvatarSlot: 添付した画像は番号付きの登場人物の一覧です。口を動かしている人物と同じ人の番号。居なければ null。\n{}",
        names.join("\n")
    )
}

fn filled(text: Option<String>) -> Option<String> {
    text.map(|text| text.trim().to_owned())
        .filter(|text| !text.is_empty())
}

fn observation_in(answer: &str, slots: &[AvatarSlot]) -> Result<VlmObservation> {
    let seen: Seen = serde_json::from_str(answer)
        .with_context(|| format!("the vision model broke the schema: {answer}"))?;
    let matched = seen.matched_avatar_slot.and_then(|number| {
        slots
            .iter()
            .find(|slot| slot.slot_number == number)
            .map(|slot| slot.character_id.clone())
    });
    Ok(VlmObservation {
        nameplate_ocr: filled(seen.nameplate_ocr),
        subtitle_ocr: filled(seen.subtitle_ocr),
        has_lip_motion: seen.has_lip_motion,
        active_speaker_visual: filled(seen.active_speaker_visual),
        scene_cut_changed_mid_utterance: seen.scene_cut_changed_mid_utterance,
        matched_avatar_character_id: matched,
    })
}

fn window_in_proxy(span: &UtteranceSpan, offset_ms: u64, duration_ms: u64) -> (u64, u64) {
    let start = span.start_ms.saturating_sub(offset_ms).min(duration_ms);
    let end = span.end_ms.saturating_sub(offset_ms).min(duration_ms);
    let length = (end - start).max(MIN_WINDOW_MS).min(duration_ms);
    let centred = start.midpoint(end).saturating_sub(length / 2);
    (centred.min(duration_ms - length), length)
}

fn spread(count: usize) -> Vec<usize> {
    if count <= MAX_FRAMES {
        return (0..count).collect();
    }
    (0..MAX_FRAMES)
        .map(|index| index * (count - 1) / (MAX_FRAMES - 1))
        .collect()
}

fn read_video(
    proxy: &Path,
    facts: &VideoFacts,
    offset_ms: u64,
    span: &UtteranceSpan,
) -> Result<VideoInput> {
    let (start_ms, length_ms) = window_in_proxy(span, offset_ms, facts.duration_ms);
    let size = (u32::try_from(facts.width)?, u32::try_from(facts.height)?);
    let frames = media::read_frames(proxy, start_ms, length_ms, "null", size)?;
    ensure!(!frames.is_empty(), "the proxy has no frames for the line");
    let indices = spread(frames.len());
    let frames = indices
        .iter()
        .map(|&index| DynamicImage::ImageRgb8(frames[index].clone()))
        .collect();
    Ok(VideoInput::from_frames(frames, PROXY_FPS, Some(indices)))
}

pub fn run(manifest: &VlmManifest) -> Result<VlmResult> {
    let count = manifest.items.len();
    progress(0, count, "load")?;
    let model = VisionModel::load(manifest.model_tier)?;
    let proxy = Path::new(&manifest.proxy_mp4_path);
    let facts = media::inspect(proxy)?;
    let tile = manifest
        .reference_avatars_tile_webp_path
        .as_ref()
        .map(|path| anyhow::Ok(ImageReader::open(path)?.with_guessed_format()?.decode()?))
        .transpose()?;
    let slots: &[AvatarSlot] = if tile.is_some() {
        &manifest.reference_avatar_legend
    } else {
        &[]
    };
    let prompt = observe_prompt(slots);
    let schema = observation_schema(slots);
    let mut observations = Vec::with_capacity(count);
    for (index, span) in manifest.items.iter().enumerate() {
        let video = read_video(proxy, &facts, manifest.scene_offset_start_ms, span)?;
        let answer = model.answer(
            &prompt,
            tile.iter().cloned().collect(),
            video,
            Constraint::JsonSchema(schema.clone()),
            OBSERVATION_TOKENS,
        )?;
        observations.push(ObservedUtterance {
            utterance_id: span.utterance_id.clone(),
            observation: observation_in(&answer, slots)?,
        });
        progress(index + 1, count, "look")?;
    }
    Ok(VlmResult { observations })
}

pub fn ask(manifest: &VlmAskManifest) -> Result<VlmAskResult> {
    progress(0, 1, "load")?;
    let model = VisionModel::load(manifest.model_tier)?;
    let proxy = Path::new(&manifest.proxy_mp4_path);
    let facts = media::inspect(proxy)?;
    let video = read_video(
        proxy,
        &facts,
        manifest.scene_offset_start_ms,
        &manifest.target,
    )?;
    let prompt = format!(
        "{}\n映像に見えることだけを根拠に、日本語 {ANSWER_CHARACTERS} 文字以内で答えてください。",
        manifest.question
    );
    let answer = model.answer(&prompt, Vec::new(), video, Constraint::None, ANSWER_TOKENS)?;
    Ok(VlmAskResult {
        answer: answer.trim().chars().take(ANSWER_CHARACTERS).collect(),
    })
}

#[cfg(test)]
mod tests {
    use super::{observation_in, spread, window_in_proxy};
    use kiridashi_worker::protocol::{AvatarSlot, UtteranceSpan};

    fn span(start_ms: u64, end_ms: u64) -> UtteranceSpan {
        UtteranceSpan {
            utterance_id: "utt_1".to_owned(),
            start_ms,
            end_ms,
        }
    }

    #[test]
    fn looks_at_one_second_or_more_inside_the_proxy() {
        assert_eq!(
            window_in_proxy(&span(601_000, 601_200), 600_000, 600_000),
            (600, 1_000)
        );
        assert_eq!(
            window_in_proxy(&span(1_199_900, 1_200_400), 600_000, 600_000),
            (599_000, 1_000)
        );
        assert_eq!(window_in_proxy(&span(0, 200), 0, 600_000), (0, 1_000));
    }

    #[test]
    fn spreads_at_most_sixteen_frames() {
        assert_eq!(spread(4), [0, 1, 2, 3]);
        let indices = spread(60);
        assert_eq!(indices.len(), 16);
        assert_eq!((indices[0], indices[15]), (0, 59));
    }

    #[test]
    fn turns_a_slot_number_into_a_character() -> anyhow::Result<()> {
        let slots = [AvatarSlot {
            slot_number: 2,
            character_id: "char_2".to_owned(),
            name: "B".to_owned(),
        }];
        let answer = r#"{"nameplateOcr":" ","subtitleOcr":"行くぞ","hasLipMotion":true,"activeSpeakerVisual":null,"sceneCutChangedMidUtterance":false,"matchedAvatarSlot":2}"#;
        let observation = observation_in(answer, &slots)?;
        assert_eq!(observation.nameplate_ocr, None);
        assert_eq!(observation.subtitle_ocr.as_deref(), Some("行くぞ"));
        assert_eq!(
            observation.matched_avatar_character_id.as_deref(),
            Some("char_2")
        );
        Ok(())
    }
}

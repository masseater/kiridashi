use std::path::Path;

use anyhow::{Result, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use ort::{session::Session, value::Tensor};

use kiridashi_worker::protocol::{EmbedManifest, EmbedResult, EmbeddedUtterance, UtteranceSpan};

use crate::{
    audio::{read_speech, speech_frame_at, speech_ms_at},
    catalog,
    fbank::{Fbank, MEL_BINS},
    flac::FlacReader,
    models, onnx,
    progress::progress,
    turns::{SpeakerActivity, WINDOW, is_overlapped},
};

const DIMENSION: usize = 256;
const MIN_SPEECH: usize = 8_000;
const WINDOW_MS: u64 = speech_ms_at(WINDOW);

struct Region {
    item: usize,
    speech: Vec<f32>,
    from: usize,
    to: usize,
}

fn regions_of(reader: &mut FlacReader, item: usize, span: &UtteranceSpan) -> Result<Vec<Region>> {
    let length = span.end_ms - span.start_ms;
    let first = span
        .start_ms
        .saturating_sub(WINDOW_MS.saturating_sub(length) / 2);
    (0..(span.end_ms - first).div_ceil(WINDOW_MS))
        .map(|index| {
            let start_ms = first + index * WINDOW_MS;
            let mut speech = read_speech(reader, start_ms, start_ms + WINDOW_MS)?;
            speech.resize(WINDOW, 0.0);
            Ok(Region {
                item,
                speech,
                from: speech_frame_at(span.start_ms.saturating_sub(start_ms)),
                to: speech_frame_at((span.end_ms - start_ms).min(WINDOW_MS)),
            })
        })
        .collect()
}

fn overlaps(reader: &mut FlacReader, items: &[UtteranceSpan]) -> Result<Vec<bool>> {
    let mut regions = Vec::new();
    for (item, span) in items.iter().enumerate() {
        regions.extend(regions_of(reader, item, span)?);
    }
    let windows: Vec<Vec<f32>> = regions
        .iter_mut()
        .map(|region| std::mem::take(&mut region.speech))
        .collect();
    let classified = SpeakerActivity::new()?.classify(&windows)?;
    let mut overlapped = vec![false; items.len()];
    for (region, classes) in regions.iter().zip(&classified) {
        overlapped[region.item] |= is_overlapped(classes, region.from, region.to);
    }
    Ok(overlapped)
}

fn long_enough(speech: Vec<f32>) -> Vec<f32> {
    if speech.is_empty() || speech.len() >= MIN_SPEECH {
        return speech;
    }
    speech.iter().copied().cycle().take(MIN_SPEECH).collect()
}

fn normalize(vector: &[f32]) -> Result<Vec<f32>> {
    let length = vector.iter().map(|value| value * value).sum::<f32>().sqrt();
    ensure!(
        length.is_finite() && length > 0.0,
        "the voice has no embedding"
    );
    Ok(vector.iter().map(|value| value / length).collect())
}

fn encode(vector: &[f32]) -> String {
    let bytes: Vec<u8> = vector
        .iter()
        .flat_map(|value| value.to_le_bytes())
        .collect();
    STANDARD.encode(bytes)
}

fn embed(session: &mut Session, fbank: &Fbank, speech: Vec<f32>) -> Result<String> {
    let features = fbank.features(&long_enough(speech))?;
    let frames = features.len() / MEL_BINS;
    ensure!(frames > 0, "the utterance has no audio");
    let outputs = session.run(ort::inputs![Tensor::from_array((
        [1, frames, MEL_BINS],
        features
    ))?])?;
    let (_, vector) = outputs[0].try_extract_tensor::<f32>()?;
    ensure!(
        vector.len() == DIMENSION,
        "the embedding has {} dimensions",
        vector.len()
    );
    Ok(encode(&normalize(vector)?))
}

pub fn run(manifest: &EmbedManifest) -> Result<EmbedResult> {
    let mut reader = FlacReader::open(Path::new(&manifest.vocals_flac_path))?;
    let count = manifest.items.len();
    progress(0, count, "overlap")?;
    let overlapped = overlaps(&mut reader, &manifest.items)?;
    let mut session = onnx::load(&models::resolve(&catalog::SPEAKER_EMBEDDING)?)?;
    let fbank = Fbank::new();
    let mut items = Vec::with_capacity(count);
    for (index, (span, is_overlapped)) in manifest.items.iter().zip(overlapped).enumerate() {
        let speech = read_speech(&mut reader, span.start_ms, span.end_ms)?;
        items.push(EmbeddedUtterance {
            utterance_id: span.utterance_id.clone(),
            is_overlapped,
            embedding_f32_base64: embed(&mut session, &fbank, speech)?,
        });
        progress(index + 1, count, "voice")?;
    }
    Ok(EmbedResult {
        embedding_dim: DIMENSION as u64,
        items,
    })
}

#[cfg(test)]
mod tests {
    use super::{encode, long_enough, normalize};

    #[test]
    fn writes_unit_vectors_as_little_endian() -> anyhow::Result<()> {
        assert_eq!(normalize(&[3.0, 4.0])?, [0.6, 0.8]);
        assert!(normalize(&[0.0, 0.0]).is_err());
        assert_eq!(encode(&[1.0]), "AACAPw==");
        Ok(())
    }

    #[test]
    fn repeats_a_short_cry() {
        let speech = long_enough(vec![0.1; 3_000]);
        assert_eq!(speech.len(), 8_000);
    }
}

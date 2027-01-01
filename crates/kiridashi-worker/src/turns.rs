use anyhow::{Result, anyhow};
use ort::{session::Session, value::Tensor};

use crate::{audio::SPEECH_RATE, catalog, device::batch_size, models, onnx};

pub const WINDOW: usize = 10 * SPEECH_RATE;
const HOP: usize = WINDOW / 2;
const CLASSES: usize = 7;
const FIRST_OVERLAP_CLASS: u8 = 4;
const FRAME_STEP: usize = 270;
const RECEPTIVE_FIELD: usize = 991;
const SMALL_BATCH: usize = 16;
const LARGE_BATCH: usize = 64;
const MIN_TURN_MS: f64 = 200.0;
const MIN_OVERLAP_MS: f64 = 250.0;
const FRAME_MS: f64 = 1000.0 * FRAME_STEP as f64 / SPEECH_RATE as f64;

pub struct SpeakerActivity {
    session: Session,
}

const fn sample_at(frame: usize) -> usize {
    frame * FRAME_STEP + RECEPTIVE_FIELD / 2
}

fn loudest(scores: &[f32; CLASSES]) -> u8 {
    let mut best = 0;
    for class in 1..CLASSES {
        if scores[class] > scores[best] {
            best = class;
        }
    }
    best as u8
}

pub fn is_overlapped(classes: &[u8], from: usize, to: usize) -> bool {
    let frames = classes
        .iter()
        .enumerate()
        .filter(|&(frame, &class)| {
            class >= FIRST_OVERLAP_CLASS && (from..to).contains(&sample_at(frame))
        })
        .count();
    frames as f64 * FRAME_MS >= MIN_OVERLAP_MS
}

fn changes_in(classes: &[u8]) -> Vec<usize> {
    let mut changes = Vec::new();
    let mut speaker: Option<u8> = None;
    let mut start = 0;
    for run in classes.chunk_by(|left, right| left == right) {
        let class = run[0];
        let is_one_speaker = (1..FIRST_OVERLAP_CLASS).contains(&class);
        if is_one_speaker && run.len() as f64 * FRAME_MS >= MIN_TURN_MS {
            if speaker.is_some_and(|previous| previous != class) {
                changes.push(sample_at(start));
            }
            speaker = Some(class);
        }
        start += run.len();
    }
    changes
}

impl SpeakerActivity {
    pub fn new() -> Result<Self> {
        Ok(Self {
            session: onnx::load(&models::resolve(&catalog::SEGMENTATION)?)?,
        })
    }

    pub fn classify(&mut self, windows: &[Vec<f32>]) -> Result<Vec<Vec<u8>>> {
        let mut classified = Vec::with_capacity(windows.len());
        for batch in windows.chunks(batch_size(SMALL_BATCH, LARGE_BATCH)) {
            let input = Tensor::from_array(([batch.len(), 1, WINDOW], batch.concat()))?;
            let outputs = self.session.run(ort::inputs![input])?;
            let (_, scores) = outputs[0].try_extract_tensor::<f32>()?;
            let frames = scores.len() / batch.len() / CLASSES;
            classified.extend(scores.chunks_exact(frames * CLASSES).map(|window| {
                window
                    .as_chunks::<CLASSES>()
                    .0
                    .iter()
                    .map(loudest)
                    .collect()
            }));
        }
        (classified.len() == windows.len())
            .then_some(classified)
            .ok_or_else(|| anyhow!("the segmentation model gave too few windows"))
    }

    pub fn changes(&mut self, speech: &[f32]) -> Result<Vec<usize>> {
        let quarter = HOP / 2;
        let padded = [vec![0.0; quarter].as_slice(), speech].concat();
        let windows: Vec<Vec<f32>> = (0..speech.len().div_ceil(HOP))
            .map(|index| {
                let mut window: Vec<f32> = padded
                    .iter()
                    .skip(index * HOP)
                    .take(WINDOW)
                    .copied()
                    .collect();
                window.resize(WINDOW, 0.0);
                window
            })
            .collect();
        let classified = self.classify(&windows)?;
        Ok(classified
            .iter()
            .enumerate()
            .flat_map(|(index, classes)| {
                changes_in(classes)
                    .into_iter()
                    .filter(|sample| (quarter..quarter + HOP).contains(sample))
                    .map(move |sample| index * HOP + sample - quarter)
            })
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use super::{changes_in, is_overlapped, sample_at};

    fn classes(parts: &[(u8, usize)]) -> Vec<u8> {
        parts
            .iter()
            .flat_map(|&(class, count)| std::iter::repeat_n(class, count))
            .collect()
    }

    #[test]
    fn finds_where_another_speaker_starts() {
        let activity = classes(&[
            (0, 10),
            (1, 30),
            (0, 5),
            (1, 20),
            (2, 4),
            (1, 9),
            (4, 6),
            (2, 40),
        ]);
        assert_eq!(changes_in(&activity), [sample_at(84)]);
    }

    #[test]
    fn counts_overlap_only_inside_the_utterance() {
        let activity = classes(&[(1, 20), (4, 15), (1, 20), (5, 14)]);
        assert!(is_overlapped(&activity, 0, sample_at(40)));
        assert!(!is_overlapped(&activity, sample_at(40), sample_at(200)));
    }
}

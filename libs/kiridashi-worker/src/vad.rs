use std::{collections::VecDeque, path::Path};

use anyhow::Result;
use ort::{session::Session, value::Tensor};

use kiridashi_worker::protocol::SpeechIsland;

use crate::{
    audio::{SPEECH_RATE, speech_ms_at, stream_speech},
    catalog, models, onnx,
    progress::progress,
};

const FRAME: usize = 512;
const CONTEXT: usize = 64;
const STATE: usize = 2 * 128;
const HYSTERESIS: f32 = 0.15;
const MIN_SPEECH_FRAMES: usize = 3;
const MAX_ISLAND_MS: u64 = 180_000;
const PROGRESS_STEP: u64 = 60 * 44_100;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Span {
    start_ms: u64,
    end_ms: u64,
}

struct SpeechDetector {
    session: Session,
    state: Vec<f32>,
    context: Vec<f32>,
    pending: VecDeque<f32>,
    probabilities: Vec<f32>,
}

impl SpeechDetector {
    fn new() -> Result<Self> {
        Ok(Self {
            session: onnx::load_on_cpu(&models::resolve(&catalog::SILERO_VAD)?)?,
            state: vec![0.0; STATE],
            context: vec![0.0; CONTEXT],
            pending: VecDeque::new(),
            probabilities: Vec::new(),
        })
    }

    fn push(&mut self, speech: &[f32]) -> Result<()> {
        self.pending.extend(speech);
        while self.pending.len() >= FRAME {
            let mut input = std::mem::take(&mut self.context);
            input.extend(self.pending.drain(..FRAME));
            self.context = input[FRAME..].to_vec();
            self.infer(input)?;
        }
        Ok(())
    }

    fn infer(&mut self, input: Vec<f32>) -> Result<()> {
        let state = std::mem::take(&mut self.state);
        let outputs = self.session.run(ort::inputs![
            "input" => Tensor::from_array(([1, CONTEXT + FRAME], input))?,
            "state" => Tensor::from_array(([2_usize, 1, 128], state))?,
            "sr" => Tensor::from_array(([1_usize], vec![SPEECH_RATE as i64]))?,
        ])?;
        let (_, probability) = outputs["output"].try_extract_tensor::<f32>()?;
        self.probabilities.extend(probability);
        self.state = outputs["stateN"].try_extract_tensor::<f32>()?.1.to_vec();
        Ok(())
    }

    fn finish(mut self) -> Result<Vec<f32>> {
        let rest = self.pending.len();
        if rest > 0 {
            self.push(&vec![0.0; FRAME - rest])?;
        }
        Ok(self.probabilities)
    }
}

const fn ms_at(frame: usize) -> u64 {
    speech_ms_at(frame * FRAME)
}

fn speech_spans(probabilities: &[f32], threshold: f32, min_silence_ms: u64) -> Vec<Span> {
    let mut spans = Vec::new();
    let mut start: Option<usize> = None;
    let mut last_speech = 0;
    for (frame, &probability) in probabilities.iter().enumerate() {
        let level = if start.is_some() {
            threshold - HYSTERESIS
        } else {
            threshold
        };
        if probability >= level {
            start.get_or_insert(frame);
            last_speech = frame;
        } else if let Some(first) = start
            && ms_at(frame - last_speech) >= min_silence_ms
        {
            spans.push((first, last_speech + 1));
            start = None;
        }
    }
    if let Some(first) = start {
        spans.push((first, last_speech + 1));
    }
    spans
        .into_iter()
        .filter(|(first, end)| end - first >= MIN_SPEECH_FRAMES)
        .map(|(first, end)| Span {
            start_ms: ms_at(first),
            end_ms: ms_at(end),
        })
        .collect()
}

fn islands_of(spans: &[Span], boundary_ms: u64, duration_ms: u64) -> Vec<SpeechIsland> {
    let mut merged: Vec<Span> = Vec::new();
    for span in spans {
        match merged.last_mut() {
            Some(island)
                if span.start_ms - island.end_ms < boundary_ms
                    && span.end_ms - island.start_ms <= MAX_ISLAND_MS =>
            {
                island.end_ms = span.end_ms;
            }
            _ => merged.push(*span),
        }
    }
    merged
        .iter()
        .enumerate()
        .map(|(index, span)| SpeechIsland {
            island_index: index as u64,
            start_ms: span.start_ms,
            end_ms: span.end_ms.min(duration_ms),
        })
        .collect()
}

pub fn detect(
    vocals: &Path,
    threshold: f32,
    min_silence_ms: u64,
    boundary_ms: u64,
) -> Result<Vec<SpeechIsland>> {
    let mut detector = SpeechDetector::new()?;
    let mut samples = 0;
    let mut reported = 0;
    stream_speech(vocals, |speech, position, total| {
        samples += speech.len();
        if position >= reported + PROGRESS_STEP {
            reported = position;
            progress(
                usize::try_from(position)?,
                usize::try_from(total)?,
                "speech",
            )?;
        }
        detector.push(speech)
    })?;
    let spans = speech_spans(&detector.finish()?, threshold, min_silence_ms);
    Ok(islands_of(&spans, boundary_ms, speech_ms_at(samples)))
}

#[cfg(test)]
mod tests {
    use super::{Span, islands_of, speech_spans};

    fn levels(parts: &[(f32, usize)]) -> Vec<f32> {
        parts
            .iter()
            .flat_map(|&(level, count)| std::iter::repeat_n(level, count))
            .collect()
    }

    #[test]
    fn splits_speech_only_at_long_pauses() {
        let probabilities = levels(&[
            (0.0, 10),
            (0.9, 20),
            (0.1, 10),
            (0.9, 10),
            (0.1, 30),
            (0.9, 1),
            (0.1, 30),
            (0.9, 10),
        ]);
        assert_eq!(
            speech_spans(&probabilities, 0.45, 600),
            [
                Span {
                    start_ms: 320,
                    end_ms: 1_600
                },
                Span {
                    start_ms: 3_552,
                    end_ms: 3_872
                },
            ]
        );
    }

    #[test]
    fn keeps_a_gap_of_three_seconds_outside_islands() {
        let spans = [(1_000, 2_000), (4_900, 5_500), (8_500, 9_000)]
            .map(|(start_ms, end_ms)| Span { start_ms, end_ms });
        let islands: Vec<(u64, u64)> = islands_of(&spans, 3_000, 8_900)
            .iter()
            .map(|island| (island.start_ms, island.end_ms))
            .collect();
        assert_eq!(islands, [(1_000, 5_500), (8_500, 8_900)]);
    }
}

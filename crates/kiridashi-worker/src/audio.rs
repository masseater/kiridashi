use std::path::Path;

use anyhow::{Result, anyhow};
use rubato::{
    Fft, FixedSync, Indexing, Resampler, audioadapter::Adapter,
    audioadapter_buffers::direct::InterleavedSlice,
};

use crate::flac::{CHANNELS, FlacReader, SAMPLE_RATE, frame_at};

pub const SPEECH_RATE: usize = 16_000;
const INPUT_BLOCK: usize = 4_410;

pub const fn speech_frame_at(ms: u64) -> usize {
    (ms * SPEECH_RATE as u64 / 1000) as usize
}

pub const fn speech_ms_at(frame: usize) -> u64 {
    frame as u64 * 1000 / SPEECH_RATE as u64
}

pub struct SpeechResampler {
    fft: Fft<f32>,
    pending: Vec<f32>,
    delay: usize,
    input_frames: usize,
    output_frames: usize,
}

impl SpeechResampler {
    pub fn new() -> Result<Self> {
        let fft = Fft::new(SAMPLE_RATE, SPEECH_RATE, INPUT_BLOCK, 1, FixedSync::Both)?;
        let delay = fft.output_delay();
        Ok(Self {
            fft,
            pending: Vec::new(),
            delay,
            input_frames: 0,
            output_frames: 0,
        })
    }

    fn resample(&mut self, block: &[f32], frames: usize) -> Result<Vec<f32>> {
        let input =
            InterleavedSlice::new(block, 1, block.len()).map_err(|error| anyhow!("{error}"))?;
        let indexing = Indexing::new().partial_len(frames);
        let output = self.fft.process(&input, Some(&indexing))?;
        let mut samples: Vec<f32> = (0..output.frames())
            .filter_map(|frame| output.read_sample(0, frame))
            .collect();
        let skipped = self.delay.min(samples.len());
        self.delay -= skipped;
        samples.drain(..skipped);
        self.output_frames += samples.len();
        Ok(samples)
    }

    pub fn push(&mut self, stereo: &[f32]) -> Result<Vec<f32>> {
        self.input_frames += stereo.len() / CHANNELS;
        self.pending.extend(
            stereo
                .as_chunks::<CHANNELS>()
                .0
                .iter()
                .map(|&[left, right]| f32::midpoint(left, right)),
        );
        let mut output = Vec::new();
        while self.pending.len() >= self.fft.input_frames_next() {
            let rest = self.pending.split_off(self.fft.input_frames_next());
            let block = std::mem::replace(&mut self.pending, rest);
            output.extend(self.resample(&block, block.len())?);
        }
        Ok(output)
    }

    pub fn finish(mut self) -> Result<Vec<f32>> {
        let wanted = self.input_frames * SPEECH_RATE / SAMPLE_RATE;
        let mut output = Vec::new();
        while self.output_frames < wanted {
            let block = std::mem::take(&mut self.pending);
            output.extend(self.resample(&block, block.len())?);
        }
        output.truncate(output.len() - (self.output_frames - wanted));
        Ok(output)
    }
}

pub fn read_speech(reader: &mut FlacReader, start_ms: u64, end_ms: u64) -> Result<Vec<f32>> {
    let stereo = reader.read_range(frame_at(start_ms), frame_at(end_ms))?;
    let mut resampler = SpeechResampler::new()?;
    let mut speech = resampler.push(&stereo)?;
    speech.extend(resampler.finish()?);
    Ok(speech)
}

pub fn stream_speech(
    path: &Path,
    mut consume: impl FnMut(&[f32], u64, u64) -> Result<()>,
) -> Result<()> {
    let mut reader = FlacReader::open(path)?;
    let mut resampler = SpeechResampler::new()?;
    let total = reader.frames();
    while let Some(block) = reader.next_block()? {
        let speech = resampler.push(&block.samples)?;
        consume(&speech, block.start, total)?;
    }
    consume(&resampler.finish()?, total, total)
}

#[cfg(test)]
mod tests {
    use std::f32::consts::TAU;

    use super::{SPEECH_RATE, SpeechResampler};
    use crate::flac::SAMPLE_RATE;

    #[test]
    fn keeps_length_and_phase_of_a_tone() -> anyhow::Result<()> {
        let frames = 3 * SAMPLE_RATE;
        let stereo: Vec<f32> = (0..frames)
            .flat_map(|frame| {
                let sample = (TAU * 440.0 * frame as f32 / SAMPLE_RATE as f32).sin();
                [sample, sample]
            })
            .collect();
        let mut resampler = SpeechResampler::new()?;
        let mut speech = Vec::new();
        for part in stereo.chunks(2_222) {
            speech.extend(resampler.push(part)?);
        }
        speech.extend(resampler.finish()?);

        assert_eq!(speech.len(), 3 * SPEECH_RATE);
        let worst = (SPEECH_RATE..2 * SPEECH_RATE)
            .map(|frame| {
                let expected = (TAU * 440.0 * frame as f32 / SPEECH_RATE as f32).sin();
                (speech[frame] - expected).abs()
            })
            .fold(0.0, f32::max);
        assert!(worst < 0.01, "{worst}");
        Ok(())
    }
}

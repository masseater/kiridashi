use std::{f32::consts::TAU, sync::Arc};

use anyhow::{Result, anyhow};
use realfft::{RealFftPlanner, RealToComplex};

use crate::audio::SPEECH_RATE;

pub const MEL_BINS: usize = 80;
const FRAME_LENGTH: usize = 400;
const FRAME_SHIFT: usize = 160;
const FFT_SIZE: usize = 512;
const LOW_HZ: f32 = 20.0;
const PRE_EMPHASIS: f32 = 0.97;
const FULL_SCALE: f32 = 32_768.0;

pub struct Fbank {
    fft: Arc<dyn RealToComplex<f32>>,
    window: Vec<f32>,
    filters: Vec<Vec<f32>>,
}

fn mel(hz: f32) -> f32 {
    1_127.0 * (hz / 700.0).ln_1p()
}

fn filters() -> Vec<Vec<f32>> {
    let nyquist = SPEECH_RATE as f32 / 2.0;
    let low = mel(LOW_HZ);
    let step = (mel(nyquist) - low) / (MEL_BINS + 1) as f32;
    (0..MEL_BINS)
        .map(|bin| {
            let left = step.mul_add(bin as f32, low);
            (0..FFT_SIZE / 2)
                .map(|index| {
                    let at = mel(index as f32 * SPEECH_RATE as f32 / FFT_SIZE as f32);
                    let rise = (at - left) / step;
                    rise.min(2.0 - rise).max(0.0)
                })
                .collect()
        })
        .collect()
}

impl Fbank {
    pub fn new() -> Self {
        let window = (0..FRAME_LENGTH)
            .map(|index| {
                let phase = TAU * index as f32 / (FRAME_LENGTH - 1) as f32;
                0.46f32.mul_add(-phase.cos(), 0.54)
            })
            .collect();
        Self {
            fft: RealFftPlanner::new().plan_fft_forward(FFT_SIZE),
            window,
            filters: filters(),
        }
    }

    fn frame(&self, samples: &[f32]) -> Result<Vec<f32>> {
        let mean = samples.iter().sum::<f32>() / samples.len() as f32;
        let centred: Vec<f32> = samples
            .iter()
            .map(|sample| (sample - mean) * FULL_SCALE)
            .collect();
        let mut input = self.fft.make_input_vec();
        for index in 0..FRAME_LENGTH {
            let previous = centred[index.saturating_sub(1)];
            input[index] = PRE_EMPHASIS.mul_add(-previous, centred[index]) * self.window[index];
        }
        let mut spectrum = self.fft.make_output_vec();
        self.fft
            .process(&mut input, &mut spectrum)
            .map_err(|error| anyhow!("{error}"))?;
        Ok(self
            .filters
            .iter()
            .map(|filter| {
                let energy: f32 = filter
                    .iter()
                    .zip(&spectrum)
                    .map(|(weight, value)| weight * value.norm_sqr())
                    .sum();
                energy.max(f32::EPSILON).ln()
            })
            .collect())
    }

    pub fn features(&self, speech: &[f32]) -> Result<Vec<f32>> {
        let mut features = speech
            .windows(FRAME_LENGTH)
            .step_by(FRAME_SHIFT)
            .map(|samples| self.frame(samples))
            .collect::<Result<Vec<_>>>()?
            .concat();
        let frames = features.len() / MEL_BINS;
        for bin in 0..MEL_BINS {
            let sum: f32 = features.iter().skip(bin).step_by(MEL_BINS).sum();
            let mean = sum / frames as f32;
            features
                .iter_mut()
                .skip(bin)
                .step_by(MEL_BINS)
                .for_each(|value| *value -= mean);
        }
        Ok(features)
    }
}

#[cfg(test)]
mod tests {
    use std::f32::consts::TAU;

    use super::{Fbank, MEL_BINS, filters, mel};

    #[test]
    fn puts_a_tone_into_the_band_around_it() {
        let tone_bin = 64;
        let hz = tone_bin as f32 * 16_000.0 / 512.0;
        let loudest = filters()
            .iter()
            .enumerate()
            .max_by(|left, right| left.1[tone_bin].total_cmp(&right.1[tone_bin]))
            .map_or(0, |(bin, _)| bin);
        let step = (mel(8_000.0) - mel(20.0)) / 81.0;
        let expected = ((mel(hz) - mel(20.0)) / step).round() as usize - 1;
        assert_eq!(loudest, expected);
    }

    #[test]
    fn centres_every_band() -> anyhow::Result<()> {
        let speech: Vec<f32> = (0..16_000)
            .map(|index| {
                let time = index as f32 / 16_000.0;
                (TAU * 400.0f32.mul_add(time, 300.0) * time).sin() * 0.3
            })
            .collect();
        let features = Fbank::new().features(&speech)?;
        assert_eq!(features.len(), 98 * MEL_BINS);
        let sum: f32 = features.iter().step_by(MEL_BINS).sum();
        assert!(sum.abs() < 0.01, "{sum}");
        Ok(())
    }
}

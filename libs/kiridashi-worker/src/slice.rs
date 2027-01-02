use std::{f32::consts::PI, fs, path::Path};

use anyhow::{Result, anyhow};
use hound::{SampleFormat, WavSpec, WavWriter};

use kiridashi_worker::protocol::{
    SliceManifest, SliceResult, SliceVideoManifest, SliceVideoResult,
};

use crate::{
    flac::{CHANNELS, FlacReader, SAMPLE_RATE, frame_at, quantize},
    media,
    progress::progress,
};

const THUMBNAIL: (u32, u32) = (320, 180);
const THUMBNAIL_FILTER: &str =
    "scale=320:180:force_original_aspect_ratio=decrease,pad=320:180:(ow-iw)/2:(oh-ih)/2,setsar=1";
const THUMBNAIL_QUALITY: f32 = 80.0;
const ONE_FRAME_MS: u64 = 500;

fn fade(samples: &mut [f32], fade_frames: usize) {
    let frames = samples.len() / CHANNELS;
    let length = fade_frames.min(frames / 2);
    for offset in 0..length {
        let gain = 0.5f32.mul_add(-(PI * offset as f32 / length as f32).cos(), 0.5);
        for frame in [offset, frames - 1 - offset] {
            samples[frame * CHANNELS..(frame + 1) * CHANNELS]
                .iter_mut()
                .for_each(|sample| *sample *= gain);
        }
    }
}

fn write_wav(path: &Path, samples: &[f32]) -> Result<()> {
    let mut writer = WavWriter::create(
        path,
        WavSpec {
            channels: CHANNELS as u16,
            sample_rate: SAMPLE_RATE as u32,
            bits_per_sample: 16,
            sample_format: SampleFormat::Int,
        },
    )?;
    for &sample in samples {
        writer.write_sample(quantize(sample))?;
    }
    writer.finalize()?;
    Ok(())
}

fn write_vocal(
    reader: &mut FlacReader,
    (start_ms, end_ms): (u64, u64),
    fade_ms: u64,
    output: &Path,
) -> Result<()> {
    let mut samples = reader.read_range(frame_at(start_ms), frame_at(end_ms))?;
    fade(&mut samples, usize::try_from(frame_at(fade_ms))?);
    write_wav(output, &samples)
}

fn write_thumbnail(source: &Path, at_ms: u64, output: &Path) -> Result<()> {
    let frames = media::read_frames(source, at_ms, ONE_FRAME_MS, THUMBNAIL_FILTER, THUMBNAIL)?;
    let frame = frames
        .first()
        .ok_or_else(|| anyhow!("the video has no frame at {at_ms} ms"))?;
    let encoded =
        webp::Encoder::from_rgb(frame, THUMBNAIL.0, THUMBNAIL.1).encode(THUMBNAIL_QUALITY);
    fs::write(output, &*encoded)?;
    Ok(())
}

pub fn run(manifest: &SliceManifest) -> Result<SliceResult> {
    let mut reader = FlacReader::open(Path::new(&manifest.vocals_flac_path))?;
    let source = Path::new(&manifest.source_path);
    let count = manifest.items.len();
    let mut sliced = Vec::with_capacity(count);
    for (index, item) in manifest.items.iter().enumerate() {
        if let Some(path) = &item.output_vocal_wav_path {
            let range = (item.clamped_start_ms, item.clamped_end_ms);
            write_vocal(&mut reader, range, manifest.fade_ms, Path::new(path))?;
        }
        if let Some(path) = &item.output_thumb_webp_path {
            write_thumbnail(source, item.thumb_at_ms, Path::new(path))?;
        }
        sliced.push(item.utterance_id.clone());
        progress(index + 1, count, "slice")?;
    }
    Ok(SliceResult {
        sliced_utterance_ids: sliced,
    })
}

pub fn video(manifest: &SliceVideoManifest) -> Result<SliceVideoResult> {
    let output = Path::new(&manifest.output_clip_mp4_path);
    media::write_clip(
        Path::new(&manifest.source_path),
        manifest.clamped_start_ms,
        manifest.clamped_end_ms - manifest.clamped_start_ms,
        media::encoders().clip,
        output,
    )?;
    Ok(SliceVideoResult {
        output_clip_mp4_path: manifest.output_clip_mp4_path.clone(),
        byte_length: fs::metadata(output)?.len(),
    })
}

#[cfg(test)]
mod tests {
    use hound::WavReader;

    use super::write_vocal;
    use crate::flac::{FlacReader, FlacWriter};

    #[test]
    fn starts_and_ends_a_cut_in_silence() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let source = directory.path().join("vocals.flac");
        let mut writer = FlacWriter::create(&source)?;
        writer.write(&vec![0.5; 2 * 44_100])?;
        writer.finish()?;

        let output = directory.path().join("line.vocal.wav");
        write_vocal(&mut FlacReader::open(&source)?, (100, 400), 15, &output)?;
        let mut wav = WavReader::open(&output)?;
        let samples = wav.samples::<i16>().collect::<Result<Vec<i16>, _>>()?;
        assert_eq!(samples.len(), 2 * 13_230);
        assert_eq!(samples[..2], [0, 0]);
        assert_eq!(samples[samples.len() - 2..], [0, 0]);
        assert_eq!(samples[13_230], 16_384);
        assert!(samples[..1_322].is_sorted());
        Ok(())
    }
}

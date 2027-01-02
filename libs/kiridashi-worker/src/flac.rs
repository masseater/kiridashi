use std::{
    fs::File,
    io::{BufWriter, Seek, SeekFrom, Write},
    path::Path,
};

use anyhow::{Context, Result, anyhow, ensure};
use flacenc::{
    bitsink::MemSink,
    component::{BitRepr, Stream, StreamInfo},
    config, encode_fixed_size_frame,
    error::{Verified, Verify},
    source::{Fill, FrameBuf},
};
use symphonia::core::{
    codecs::audio::{AudioDecoder, AudioDecoderOptions},
    formats::{FormatOptions, FormatReader, SeekMode, SeekTo, TrackType, probe::Hint},
    io::{MediaSourceStream, MediaSourceStreamOptions},
    meta::MetadataOptions,
    units::Timestamp,
};

pub const SAMPLE_RATE: usize = 44_100;
pub const CHANNELS: usize = 2;
const BITS_PER_SAMPLE: usize = 16;
const BLOCK_SIZE: usize = 4096;
const FULL_SCALE: f32 = 32_768.0;

fn bytes_of(component: &impl BitRepr) -> Result<Vec<u8>> {
    let mut sink = MemSink::<u8>::new();
    component
        .write(&mut sink)
        .map_err(|error| anyhow!("{error}"))?;
    Ok(sink.as_slice().to_vec())
}

pub const fn frame_at(ms: u64) -> u64 {
    ms * SAMPLE_RATE as u64 / 1000
}

pub fn quantize(sample: f32) -> i16 {
    (sample * FULL_SCALE)
        .round()
        .clamp(f32::from(i16::MIN), f32::from(i16::MAX)) as i16
}

pub struct FlacReader {
    format: Box<dyn FormatReader>,
    decoder: Box<dyn AudioDecoder>,
    track_id: u32,
    frames: u64,
}

pub struct Block {
    pub start: u64,
    pub samples: Vec<f32>,
}

impl Block {
    pub const fn frames(&self) -> usize {
        self.samples.len() / CHANNELS
    }
}

impl FlacReader {
    pub fn open(path: &Path) -> Result<Self> {
        let file = File::open(path).with_context(|| format!("cannot open {}", path.display()))?;
        let source = MediaSourceStream::new(Box::new(file), MediaSourceStreamOptions::default());
        let mut hint = Hint::new();
        hint.with_extension("flac");
        let format = symphonia::default::get_probe()
            .probe(
                &hint,
                source,
                FormatOptions::default(),
                MetadataOptions::default(),
            )
            .with_context(|| format!("{} is not FLAC", path.display()))?;
        let track = format
            .default_track(TrackType::Audio)
            .ok_or_else(|| anyhow!("{} has no audio", path.display()))?;
        let parameters = track
            .codec_params
            .as_ref()
            .and_then(|parameters| parameters.audio())
            .ok_or_else(|| anyhow!("{} has no audio parameters", path.display()))?;
        ensure!(
            parameters.sample_rate == Some(SAMPLE_RATE as u32)
                && parameters
                    .channels
                    .as_ref()
                    .is_some_and(|channels| channels.count() == CHANNELS),
            "{} is not 44.1 kHz stereo",
            path.display()
        );
        let frames = track
            .num_frames
            .ok_or_else(|| anyhow!("{} has no length", path.display()))?;
        let decoder = symphonia::default::get_codecs()
            .make_audio_decoder(parameters, &AudioDecoderOptions::default())?;
        let track_id = track.id;
        Ok(Self {
            format,
            decoder,
            track_id,
            frames,
        })
    }

    pub const fn frames(&self) -> u64 {
        self.frames
    }

    pub fn next_block(&mut self) -> Result<Option<Block>> {
        while let Some(packet) = self.format.next_packet()? {
            if packet.track_id == self.track_id {
                let decoded = self.decoder.decode(&packet)?;
                let mut samples = Vec::new();
                decoded.copy_to_vec_interleaved(&mut samples);
                return Ok(Some(Block {
                    start: u64::try_from(packet.pts.get())?,
                    samples,
                }));
            }
        }
        Ok(None)
    }

    pub fn read_range(&mut self, start: u64, end: u64) -> Result<Vec<f32>> {
        let length = usize::try_from(end.saturating_sub(start))?;
        let mut output = vec![0.0; length * CHANNELS];
        if start >= self.frames || length == 0 {
            return Ok(output);
        }
        self.format.seek(
            SeekMode::Accurate,
            SeekTo::Timestamp {
                ts: Timestamp::new(i64::try_from(start)?),
                track_id: self.track_id,
            },
        )?;
        self.decoder.reset();
        while let Some(block) = self.next_block()? {
            if block.start >= end {
                break;
            }
            let from = block.start.max(start);
            let to = (block.start + block.frames() as u64).min(end);
            if from < to {
                let source = usize::try_from(from - block.start)? * CHANNELS;
                let target = usize::try_from(from - start)? * CHANNELS;
                let count = usize::try_from(to - from)? * CHANNELS;
                output[target..target + count]
                    .copy_from_slice(&block.samples[source..source + count]);
            }
        }
        Ok(output)
    }
}

pub struct FlacWriter {
    output: BufWriter<File>,
    encoder: Verified<config::Encoder>,
    info: StreamInfo,
    buffer: FrameBuf,
    pending: Vec<i32>,
    frame_number: usize,
    frames: u64,
}

impl FlacWriter {
    pub fn create(path: &Path) -> Result<Self> {
        let file =
            File::create(path).with_context(|| format!("cannot create {}", path.display()))?;
        let mut info = StreamInfo::new(SAMPLE_RATE, CHANNELS, BITS_PER_SAMPLE)?;
        info.set_block_sizes(BLOCK_SIZE, BLOCK_SIZE)?;
        let encoder = config::Encoder::default()
            .into_verified()
            .map_err(|(_, error)| anyhow!("{error}"))?;
        let mut writer = Self {
            output: BufWriter::new(file),
            encoder,
            info,
            buffer: FrameBuf::with_size(CHANNELS, BLOCK_SIZE)?,
            pending: Vec::with_capacity(BLOCK_SIZE * CHANNELS),
            frame_number: 0,
            frames: 0,
        };
        writer.write_header()?;
        Ok(writer)
    }

    fn write_header(&mut self) -> Result<()> {
        let header = bytes_of(&Stream::with_stream_info(self.info.clone()))?;
        self.output.write_all(&header)?;
        Ok(())
    }

    fn write_frame(&mut self, interleaved: &[i32]) -> Result<()> {
        let frames = interleaved.len() / CHANNELS;
        self.buffer.resize(frames);
        self.buffer
            .fill_interleaved(interleaved)
            .map_err(|error| anyhow!("{error}"))?;
        let frame =
            encode_fixed_size_frame(&self.encoder, &self.buffer, self.frame_number, &self.info)
                .map_err(|error| anyhow!("{error}"))?;
        self.output.write_all(&bytes_of(&frame)?)?;
        self.frame_number += 1;
        self.frames += frames as u64;
        Ok(())
    }

    pub fn write(&mut self, interleaved: &[f32]) -> Result<()> {
        self.pending.extend(
            interleaved
                .iter()
                .map(|&sample| i32::from(quantize(sample))),
        );
        let block = BLOCK_SIZE * CHANNELS;
        let ready = self.pending.len() / block * block;
        let rest = self.pending.split_off(ready);
        let complete = std::mem::replace(&mut self.pending, rest);
        complete
            .chunks_exact(block)
            .try_for_each(|frame| self.write_frame(frame))
    }

    pub fn finish(mut self) -> Result<u64> {
        let rest = std::mem::take(&mut self.pending);
        if !rest.is_empty() {
            self.write_frame(&rest)?;
        }
        self.info.set_total_samples(usize::try_from(self.frames)?);
        self.output.seek(SeekFrom::Start(0))?;
        self.write_header()?;
        self.output.flush()?;
        self.output.get_ref().sync_all()?;
        Ok(self.frames)
    }
}

#[cfg(test)]
mod tests {
    use super::{CHANNELS, FlacReader, FlacWriter, quantize};

    fn tone(frames: usize) -> Vec<f32> {
        (0..frames * CHANNELS)
            .map(|index| {
                let wave = (index as f32 * 0.013).sin() * 0.4;
                f32::from(quantize(wave)) / 32_768.0
            })
            .collect()
    }

    #[test]
    fn reads_back_every_sample_it_wrote() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let path = directory.path().join("tone.flac");
        let samples = tone(100_001);
        let mut writer = FlacWriter::create(&path)?;
        for part in samples.chunks(7_778) {
            writer.write(part)?;
        }
        assert_eq!(writer.finish()?, 100_001);

        let mut reader = FlacReader::open(&path)?;
        assert_eq!(reader.frames(), 100_001);
        assert_eq!(reader.read_range(0, 100_001)?, samples);
        assert_eq!(
            reader.read_range(50_003, 61_007)?,
            samples[50_003 * 2..61_007 * 2]
        );
        Ok(())
    }

    #[test]
    fn fills_what_lies_past_the_end_with_silence() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let path = directory.path().join("short.flac");
        let samples = tone(1_000);
        let mut writer = FlacWriter::create(&path)?;
        writer.write(&samples)?;
        writer.finish()?;

        let range = FlacReader::open(&path)?.read_range(900, 1_100)?;
        assert_eq!(range[..200], samples[1_800..]);
        assert!(range[200..].iter().all(|&sample| sample == 0.0));
        Ok(())
    }
}

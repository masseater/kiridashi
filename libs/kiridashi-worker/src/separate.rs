use std::{fs, path::Path};

use anyhow::{Result, anyhow};
use candle_core::DType;
use candle_nn::VarBuilder;
use candle_roformer::{
    DeviceChoice, InferenceConfig, MelBandRoformer, SeparatorConfig,
    separate::separate_all_with_config,
};

use kiridashi_worker::protocol::{SeparateManifest, SeparateResult};

use crate::{
    catalog,
    device::{USES_CUDA, batch_size},
    flac::{CHANNELS, FlacReader, FlacWriter, SAMPLE_RATE, frame_at},
    models,
    progress::progress,
};

const MODEL_CONFIG: &str = include_str!("melband.yaml");
const WINDOW_SECONDS: usize = 8;
const OVERLAP_SECONDS: usize = 1;
const SMALL_BATCH: usize = 1;
const LARGE_BATCH: usize = 8;
const ROUNDING_FRAMES: u64 = 45;

struct VocalModel {
    network: MelBandRoformer,
    inference: InferenceConfig,
}

impl VocalModel {
    fn load() -> Result<Self> {
        let weights = fs::read(models::resolve(&catalog::SEPARATION)?)?;
        let choice = if USES_CUDA {
            DeviceChoice::Cuda
        } else {
            DeviceChoice::Cpu
        };
        let device = choice.resolve()?;
        let config = SeparatorConfig::from_yaml_str(MODEL_CONFIG)?;
        let builder = VarBuilder::from_buffered_safetensors(weights, DType::F32, &device)?;
        Ok(Self {
            network: MelBandRoformer::new(&config, builder)?,
            inference: InferenceConfig {
                segment_size: Some(WINDOW_SECONDS * SAMPLE_RATE),
                step_size: Some((WINDOW_SECONDS - OVERLAP_SECONDS) * SAMPLE_RATE),
                fade_size: Some(OVERLAP_SECONDS * SAMPLE_RATE),
                batch_size: batch_size(SMALL_BATCH, LARGE_BATCH),
                normalization: 0.0,
                ..InferenceConfig::melband()
            },
        })
    }

    fn vocals(&self, interleaved: &[f32]) -> Result<Vec<f32>> {
        let frames = interleaved.len() / CHANNELS;
        let planar: Vec<f32> = (0..CHANNELS)
            .flat_map(|channel| interleaved.iter().skip(channel).step_by(CHANNELS).copied())
            .collect();
        let stems = separate_all_with_config(&self.network, &planar, CHANNELS, &self.inference)?;
        let vocals = stems
            .first()
            .ok_or_else(|| anyhow!("the separation model gave no vocals"))?;
        Ok((0..frames)
            .flat_map(|frame| (0..CHANNELS).map(move |channel| vocals[channel * frames + frame]))
            .collect())
    }
}

struct ChunkRange {
    start: u64,
    end: u64,
    context_start: u64,
    context_end: u64,
}

fn chunk_range(start_ms: u64, end_ms: u64, overlap_ms: u64, total: u64) -> ChunkRange {
    let start = frame_at(start_ms).min(total);
    let nominal = frame_at(end_ms);
    let end = if nominal + ROUNDING_FRAMES >= total {
        total
    } else {
        nominal
    };
    ChunkRange {
        start,
        end,
        context_start: start.saturating_sub(frame_at(overlap_ms)),
        context_end: (end + frame_at(overlap_ms)).min(total),
    }
}

fn separate_chunk(
    input: &Path,
    output: &Path,
    (start_ms, end_ms, overlap_ms): (u64, u64, u64),
    vocals_of: impl FnOnce(&[f32]) -> Result<Vec<f32>>,
) -> Result<u64> {
    let mut reader = FlacReader::open(input)?;
    let range = chunk_range(start_ms, end_ms, overlap_ms, reader.frames());
    let mixed = reader.read_range(range.context_start, range.context_end)?;
    let vocals = vocals_of(&mixed)?;
    let from = usize::try_from(range.start - range.context_start)? * CHANNELS;
    let length = usize::try_from(range.end - range.start)? * CHANNELS;
    let mut writer = FlacWriter::create(output)?;
    writer.write(&vocals[from..from + length])?;
    writer.finish()
}

fn merge(chunks: &[String], output: &Path) -> Result<u64> {
    let mut writer = FlacWriter::create(output)?;
    for (index, chunk) in chunks.iter().enumerate() {
        let mut reader = FlacReader::open(Path::new(chunk))?;
        while let Some(block) = reader.next_block()? {
            writer.write(&block.samples)?;
        }
        progress(index + 1, chunks.len(), "merge")?;
    }
    writer.finish()
}

pub fn run(manifest: &SeparateManifest) -> Result<SeparateResult> {
    let (output, sample_count) = match manifest {
        SeparateManifest::Chunk {
            audio_flac_path,
            chunk_start_ms,
            chunk_end_ms,
            overlap_ms,
            output_chunk_flac_path,
        } => {
            progress(0, 1, "separate")?;
            let model = VocalModel::load()?;
            let count = separate_chunk(
                Path::new(audio_flac_path),
                Path::new(output_chunk_flac_path),
                (*chunk_start_ms, *chunk_end_ms, *overlap_ms),
                |mixed| model.vocals(mixed),
            )?;
            (output_chunk_flac_path, count)
        }
        SeparateManifest::Merge {
            ordered_chunk_flac_paths,
            output_vocals_flac_path,
        } => {
            let count = merge(ordered_chunk_flac_paths, Path::new(output_vocals_flac_path))?;
            (output_vocals_flac_path, count)
        }
    };
    Ok(SeparateResult {
        output_flac_path: output.clone(),
        sample_count,
    })
}

#[cfg(test)]
mod tests {
    use super::{merge, separate_chunk};
    use crate::flac::{FlacReader, FlacWriter};

    #[test]
    fn joins_sixty_second_chunks_without_losing_a_sample() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let source = directory.path().join("audio.flac");
        let duration_ms = 125_333;
        let frames = duration_ms * 441 / 10 + 17;
        let samples: Vec<f32> = (0..frames * 2)
            .map(|index| (index % 977) as f32 / 1_024.0 - 0.5)
            .collect();
        let mut writer = FlacWriter::create(&source)?;
        writer.write(&samples)?;
        writer.finish()?;

        let chunks = (0..3)
            .map(|index| {
                let path = directory.path().join(format!("vocal_chunk_{index}.flac"));
                let range = (
                    index * 60_000,
                    ((index + 1) * 60_000).min(duration_ms),
                    1_000,
                );
                separate_chunk(&source, &path, range, |mixed| Ok(mixed.to_vec()))?;
                Ok(path.display().to_string())
            })
            .collect::<anyhow::Result<Vec<String>>>()?;
        let output = directory.path().join("vocals.flac");
        assert_eq!(merge(&chunks, &output)?, frames);

        let mut reader = FlacReader::open(&output)?;
        assert_eq!(reader.frames(), frames);
        assert_eq!(reader.read_range(0, frames)?, samples);
        Ok(())
    }
}

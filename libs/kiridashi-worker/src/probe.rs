use std::{
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    path::Path,
};

use anyhow::{Context, Result};

use kiridashi_worker::protocol::{ProbeManifest, ProbeResult, ProbedScene};

use crate::{media, progress::progress};

const SAMPLE_BYTES: u64 = 4 * 1024 * 1024;

fn fingerprint(path: &Path) -> Result<String> {
    let mut file = File::open(path).with_context(|| format!("cannot open {}", path.display()))?;
    let size = file.metadata()?.len();
    let mut hasher = blake3::Hasher::new();
    hasher.update(&size.to_le_bytes());
    for offset in [0, size / 2, size.saturating_sub(SAMPLE_BYTES)] {
        file.seek(SeekFrom::Start(offset))?;
        hasher.update_reader(file.by_ref().take(SAMPLE_BYTES))?;
    }
    Ok(hasher.finalize().to_hex().to_string())
}

fn scene_ranges(duration_ms: u64, target_ms: u64) -> Vec<(u64, u64)> {
    (0..duration_ms.div_ceil(target_ms))
        .map(|index| {
            (
                index * target_ms,
                ((index + 1) * target_ms).min(duration_ms),
            )
        })
        .collect()
}

pub fn run(manifest: &ProbeManifest) -> Result<ProbeResult> {
    let source = Path::new(&manifest.source_path);
    let directory = Path::new(&manifest.work_dir);
    let audio = directory.join("audio.flac");
    let facts = media::inspect(source)?;
    let mut result = ProbeResult {
        content_fingerprint: fingerprint(source)?,
        duration_ms: facts.duration_ms,
        width: facts.width,
        height: facts.height,
        fps_num: facts.fps_num,
        fps_den: facts.fps_den,
        audio_flac_path: audio.display().to_string(),
        scenes: Vec::new(),
    };
    if manifest.target_scene_duration_ms == 0 {
        return Ok(result);
    }

    let ranges = scene_ranges(facts.duration_ms, manifest.target_scene_duration_ms);
    let steps = ranges.len() + 1;
    fs::create_dir_all(directory)?;
    progress(0, steps, "audio")?;
    media::extract_audio(source, facts.duration_ms, &audio)?;

    let encoder = media::encoders().proxy;
    for (index, &(start_ms, end_ms)) in ranges.iter().enumerate() {
        progress(index + 1, steps, format!("scene {}", index + 1))?;
        let proxy = directory.join(format!("scene_{index}.proxy.mp4"));
        media::write_proxy(source, start_ms, end_ms - start_ms, encoder, &proxy)?;
        result.scenes.push(ProbedScene {
            scene_index: index as u64,
            start_ms,
            end_ms,
            proxy_byte_length: fs::metadata(&proxy)?.len(),
            proxy_mp4_path: proxy.display().to_string(),
        });
    }

    Ok(result)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::{SAMPLE_BYTES, fingerprint, scene_ranges};

    fn bytes(length: u64) -> Vec<u8> {
        (0..length).map(|index| (index * 31 % 251) as u8).collect()
    }

    fn expected(content: &[u8]) -> String {
        let sample = SAMPLE_BYTES as usize;
        let mut hasher = blake3::Hasher::new();
        hasher.update(&(content.len() as u64).to_le_bytes());
        for offset in [0, content.len() / 2, content.len().saturating_sub(sample)] {
            hasher.update(&content[offset..content.len().min(offset + sample)]);
        }
        hasher.finalize().to_hex().to_string()
    }

    #[test]
    fn samples_the_same_bytes_around_twelve_mebibytes() -> anyhow::Result<()> {
        let directory = tempfile::tempdir()?;
        let limit = 3 * SAMPLE_BYTES;
        let mut seen = Vec::new();
        for length in [1, limit - 1, limit, limit + 1, limit + SAMPLE_BYTES] {
            let path = directory.path().join(format!("{length}.bin"));
            let content = bytes(length);
            fs::write(&path, &content)?;
            let digest = fingerprint(&path)?;
            assert_eq!(digest, expected(&content));
            assert_eq!(digest, fingerprint(&path)?);
            assert!(!seen.contains(&digest));
            seen.push(digest);
        }
        Ok(())
    }

    #[test]
    fn cuts_scenes_up_to_the_end() {
        assert_eq!(
            scene_ranges(1_500_000, 600_000),
            [(0, 600_000), (600_000, 1_200_000), (1_200_000, 1_500_000)]
        );
        assert_eq!(scene_ranges(600_000, 600_000), [(0, 600_000)]);
    }
}

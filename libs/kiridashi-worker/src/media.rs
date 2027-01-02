use std::{
    fs,
    io::{Read, Write},
    path::Path,
    process::{Command, Stdio},
};

use anyhow::{Context, Result, anyhow, bail, ensure};
use image::RgbImage;
use serde::Deserialize;

const NVENC_PROXY: [&str; 6] = ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "30"];
const X264_PROXY: [&str; 6] = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "30"];
const NVENC_CLIP: [&str; 4] = ["-c:v", "h264_nvenc", "-cq", "20"];
const X264_CLIP: [&str; 6] = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20"];

const READ_FPS: &str = "2";

pub struct Encoders {
    pub proxy: &'static [&'static str],
    pub clip: &'static [&'static str],
}

#[derive(Debug, PartialEq, Eq)]
pub struct VideoFacts {
    pub duration_ms: u64,
    pub width: u64,
    pub height: u64,
    pub fps_num: u64,
    pub fps_den: u64,
}

#[derive(Deserialize)]
struct Probed {
    streams: Vec<ProbedStream>,
    format: ProbedFormat,
}

#[derive(Deserialize)]
struct ProbedStream {
    width: u64,
    height: u64,
    avg_frame_rate: String,
    r_frame_rate: String,
}

#[derive(Deserialize)]
struct ProbedFormat {
    duration: String,
}

fn ffmpeg() -> Command {
    let mut command = Command::new("ffmpeg");
    command
        .args(["-hide_banner", "-loglevel", "error", "-y"])
        .stdin(Stdio::null());
    command
}

pub fn seconds(ms: u64) -> String {
    format!("{}.{:03}", ms / 1000, ms % 1000)
}

fn finish(command: &mut Command) -> Result<Vec<u8>> {
    let output = command
        .output()
        .with_context(|| format!("cannot start {}", command.get_program().display()))?;
    if !output.status.success() {
        bail!(
            "{} failed with {}: {}",
            command.get_program().display(),
            output.status,
            String::from_utf8_lossy(&output.stderr).trim()
        );
    }
    Ok(output.stdout)
}

pub fn encoders() -> Encoders {
    let has_nvenc = finish(ffmpeg().args([
        "-f",
        "lavfi",
        "-i",
        "color=size=256x256:duration=0.2:rate=10",
        "-c:v",
        "h264_nvenc",
        "-f",
        "null",
        "-",
    ]))
    .is_ok();
    if has_nvenc {
        Encoders {
            proxy: &NVENC_PROXY,
            clip: &NVENC_CLIP,
        }
    } else {
        Encoders {
            proxy: &X264_PROXY,
            clip: &X264_CLIP,
        }
    }
}

fn frame_rate(text: &str) -> Option<(u64, u64)> {
    let (num, den) = text.split_once('/')?;
    let rate = (num.parse().ok()?, den.parse().ok()?);
    (rate.0 > 0 && rate.1 > 0).then_some(rate)
}

fn facts_in(json: &[u8]) -> Result<VideoFacts> {
    let probed: Probed = serde_json::from_slice(json).context("ffprobe found no video")?;
    let stream = probed
        .streams
        .first()
        .ok_or_else(|| anyhow!("the file has no video"))?;
    let (fps_num, fps_den) = frame_rate(&stream.avg_frame_rate)
        .or_else(|| frame_rate(&stream.r_frame_rate))
        .ok_or_else(|| anyhow!("the video has no frame rate"))?;
    let duration: f64 = probed
        .format
        .duration
        .parse()
        .context("the video has no duration")?;
    Ok(VideoFacts {
        duration_ms: (duration * 1000.0).floor() as u64,
        width: stream.width,
        height: stream.height,
        fps_num,
        fps_den,
    })
}

pub fn inspect(path: &Path) -> Result<VideoFacts> {
    let json = finish(
        Command::new("ffprobe")
            .args(["-v", "error", "-select_streams", "V:0"])
            .args([
                "-show_entries",
                "stream=width,height,avg_frame_rate,r_frame_rate",
            ])
            .args(["-show_entries", "format=duration", "-of", "json"])
            .arg(path),
    )?;
    facts_in(&json)
}

pub fn extract_audio(source: &Path, duration_ms: u64, output: &Path) -> Result<()> {
    finish(
        ffmpeg()
            .arg("-i")
            .arg(source)
            .args(["-map", "0:a:0", "-vn"])
            .args(["-af", "aresample=async=1:first_pts=0,apad"])
            .args(["-t", &seconds(duration_ms)])
            .args(["-ar", "44100", "-ac", "2", "-sample_fmt", "s16"])
            .args(["-c:a", "flac", "-f", "flac"])
            .arg(output),
    )
    .context("cannot read the audio of the video")?;
    Ok(())
}

pub fn write_proxy(
    source: &Path,
    start_ms: u64,
    length_ms: u64,
    encoder: &[&str],
    output: &Path,
) -> Result<()> {
    finish(
        ffmpeg()
            .args(["-ss", &seconds(start_ms), "-t", &seconds(length_ms), "-i"])
            .arg(source)
            .args(["-map", "0:V:0", "-an"])
            .args(["-vf", "fps=4,scale=-2:480:flags=bicubic"])
            .args(encoder)
            .args(["-pix_fmt", "yuv420p", "-g", "16"])
            .args(["-movflags", "+faststart", "-f", "mp4"])
            .arg(output),
    )?;
    Ok(())
}

pub fn write_clip(
    source: &Path,
    start_ms: u64,
    length_ms: u64,
    encoder: &[&str],
    output: &Path,
) -> Result<()> {
    finish(
        ffmpeg()
            .args(["-ss", &seconds(start_ms), "-i"])
            .arg(source)
            .args(["-t", &seconds(length_ms)])
            .args(["-map", "0:V:0", "-map", "0:a:0?"])
            .args(encoder)
            .args(["-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k"])
            .args(["-movflags", "+faststart", "-f", "mp4"])
            .arg(output),
    )?;
    Ok(())
}

pub fn read_frames(
    source: &Path,
    start_ms: u64,
    length_ms: u64,
    filter: &str,
    size: (u32, u32),
) -> Result<Vec<RgbImage>> {
    let mut child = ffmpeg()
        .args(["-ss", &seconds(start_ms), "-i"])
        .arg(source)
        .args(["-t", &seconds(length_ms), "-map", "0:V:0"])
        .args(["-vf", filter, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
        .stdout(Stdio::piped())
        .spawn()
        .context("cannot start ffmpeg")?;
    let mut raw = Vec::new();
    if let Some(mut output) = child.stdout.take() {
        output.read_to_end(&mut raw)?;
    }
    ensure!(
        child.wait()?.success(),
        "cannot read frames of {}",
        source.display()
    );
    let bytes = size.0 as usize * size.1 as usize * 3;
    raw.chunks_exact(bytes)
        .map(|frame| {
            RgbImage::from_raw(size.0, size.1, frame.to_vec())
                .ok_or_else(|| anyhow!("ffmpeg gave a frame of another size"))
        })
        .collect()
}

pub fn write_frames(frames: &[&RgbImage], size: (u32, u32)) -> Result<Vec<u8>> {
    let directory = tempfile::tempdir()?;
    let path = directory.path().join("frames.mkv");
    let mut child = ffmpeg()
        .args(["-f", "rawvideo", "-pix_fmt", "rgb24"])
        .args(["-s", &format!("{}x{}", size.0, size.1)])
        .args(["-r", READ_FPS, "-i", "-"])
        .args(["-c:v", "ffv1", "-pix_fmt", "bgr0"])
        .arg(&path)
        .stdin(Stdio::piped())
        .spawn()
        .context("cannot start ffmpeg")?;
    if let Some(mut input) = child.stdin.take() {
        for frame in frames {
            input.write_all(frame)?;
        }
    }
    ensure!(child.wait()?.success(), "cannot write the frames");
    Ok(fs::read(&path)?)
}

#[cfg(test)]
mod tests {
    use super::{VideoFacts, facts_in, seconds};

    #[test]
    fn reads_what_ffprobe_prints() -> anyhow::Result<()> {
        let json = br#"{"streams":[{"width":1920,"height":1080,"r_frame_rate":"24000/1001","avg_frame_rate":"0/0"}],"format":{"duration":"7200.041999"}}"#;
        assert_eq!(
            facts_in(json)?,
            VideoFacts {
                duration_ms: 7_200_041,
                width: 1920,
                height: 1080,
                fps_num: 24_000,
                fps_den: 1_001,
            }
        );
        Ok(())
    }

    #[test]
    fn writes_times_without_rounding() {
        assert_eq!(seconds(61_005), "61.005");
    }
}

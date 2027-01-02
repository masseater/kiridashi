use std::{fs::File, io::BufReader, path::PathBuf, process::ExitCode};

use anyhow::{Context, Result};
use clap::{Args, Parser, Subcommand};
use serde::de::DeserializeOwned;

use crate::{embed, probe, progress, separate, slice, transcribe, vlm};

const OUT_OF_MEMORY_EXIT: u8 = 86;
const OUT_OF_MEMORY_MARK: &str = "CUDA_ERROR_OUT_OF_MEMORY";

#[derive(Parser)]
#[command(version, about)]
struct Cli {
    #[command(subcommand)]
    stage: Stage,
}

#[derive(Args)]
struct Input {
    #[arg(long)]
    manifest: PathBuf,
}

#[derive(Subcommand)]
enum Stage {
    Probe(Input),
    Separate(Input),
    Transcribe(Input),
    Embed(Input),
    Vlm(Input),
    VlmAsk(Input),
    Slice(Input),
    SliceVideo(Input),
}

impl Input {
    fn read<T: DeserializeOwned>(&self) -> Result<T> {
        let file = File::open(&self.manifest)
            .with_context(|| format!("cannot open {}", self.manifest.display()))?;
        serde_json::from_reader(BufReader::new(file))
            .with_context(|| format!("{} is not a manifest", self.manifest.display()))
    }
}

fn execute(stage: &Stage) -> Result<()> {
    match stage {
        Stage::Probe(input) => progress::result(probe::run(&input.read()?)?),
        Stage::Separate(input) => progress::result(separate::run(&input.read()?)?),
        Stage::Transcribe(input) => transcribe::run(&input.read()?),
        Stage::Embed(input) => progress::result(embed::run(&input.read()?)?),
        Stage::Vlm(input) => progress::result(vlm::run(&input.read()?)?),
        Stage::VlmAsk(input) => progress::result(vlm::ask(&input.read()?)?),
        Stage::Slice(input) => progress::result(slice::run(&input.read()?)?),
        Stage::SliceVideo(input) => progress::result(slice::video(&input.read()?)?),
    }
}

fn is_out_of_memory(report: &str) -> bool {
    let report = report.to_ascii_lowercase();
    report.contains("out of memory") || report.contains("out_of_memory")
}

pub fn run() -> ExitCode {
    match execute(&Cli::parse().stage) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            let report = format!("{error:#}");
            eprintln!("{report}");
            if is_out_of_memory(&report) {
                eprintln!("{OUT_OF_MEMORY_MARK}");
                ExitCode::from(OUT_OF_MEMORY_EXIT)
            } else {
                ExitCode::FAILURE
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::is_out_of_memory;

    #[test]
    fn tells_a_full_gpu_from_other_failures() {
        assert!(is_out_of_memory(
            "DriverError(CUDA_ERROR_OUT_OF_MEMORY, \"out of memory\")"
        ));
        assert!(!is_out_of_memory("no such file"));
    }
}

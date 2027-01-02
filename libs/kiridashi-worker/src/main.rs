mod audio;
mod catalog;
mod cli;
mod device;
mod embed;
mod fbank;
mod flac;
mod llama;
mod media;
mod models;
mod onnx;
mod probe;
mod progress;
mod separate;
mod slice;
mod transcribe;
mod turns;
mod vad;
mod vlm;
mod words;

use std::process::ExitCode;

#[global_allocator]
static ALLOCATOR: mimalloc::MiMalloc = mimalloc::MiMalloc;

fn main() -> ExitCode {
    cli::run()
}

# kiridashi

![Logo](.github/logo.svg)

kiridashi turns a long video into a transcript that names the speaker of every line, and cuts any line out as a clean voice or a clip. It runs on your own computer: the video never leaves it, and Claude reads only text.

- A Rust worker separates the vocals, transcribes them, compares voices and looks at the picture on the GPU.
- Each GPU stage runs on this computer or on Google Colab, and you can switch between chunks.
- Claude names the cast and corrects the transcript from text.
- In the studio you listen, reassign a line with a number key, trim it, and export it.

## Start

You need Windows 11, an NVIDIA GPU of the RTX 30 series or newer with 10 GB of memory, a current NVIDIA driver, and a Claude subscription or an API key. Nothing else has to be installed.

1. Download `kiridashi-windows-x86_64.zip` from the [latest release](https://github.com/masseater/kiridashi/releases/latest) and extract it.
2. Sign in to [Claude Code](https://code.claude.com/docs) on this computer, or set `ANTHROPIC_API_KEY`.
3. Run `kiridashi.cmd`. Windows warns about an unknown publisher, because the file is not signed: choose "More info", then "Run anyway".

The studio opens at `http://127.0.0.1:4319`. The first start downloads the Claude Agent SDK, and the worker downloads each model on first use and checks its hash. To keep the data elsewhere or to use another port, add `--data-dir <folder>` or `--port <number>` to the command.

## Use Google Colab

1. Create an OAuth client of the type "Desktop app" in Google Cloud, and set `KIRIDASHI_COLAB_CLIENT_ID` and `KIRIDASHI_COLAB_CLIENT_SECRET`.
2. Start kiridashi, sign in to Colab from the studio, and choose Colab for a stage.

Colab downloads the Linux worker of the same release. To use a worker that you built, set `KIRIDASHI_COLAB_WORKER_URL` to the address of its `.tar.gz` and `KIRIDASHI_COLAB_WORKER_SHA256` to its SHA-256. Files over 100 MiB are refused, so the source video stays on this computer.

## Build

Building needs CUDA 12 and CMake, and running the result needs [FFmpeg](https://ffmpeg.org) with NVENC and `llama-server` of a [llama.cpp release](https://github.com/ggml-org/llama.cpp/releases) on the `PATH`.

```sh
vp install
cargo build --release --features cuda
vp run -r build
vp run -r studio
```

## License

[AGPL-3.0](LICENSE)

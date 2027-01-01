# kiridashi

![Logo](.github/logo.svg)

kiridashi turns a long video into a transcript that names the speaker of every line, and cuts any line out as a clean voice or a clip. It runs on your own computer: the video never leaves it, and Claude reads only text.

- A Rust worker separates the vocals, transcribes them, compares voices and looks at the picture on the GPU.
- Each GPU stage runs on this computer or on Google Colab, and you can switch between chunks.
- Claude names the cast and corrects the transcript from text.
- In the studio you listen, reassign a line with a number key, trim it, and export it.

## Build

The local stages need an NVIDIA GPU with 10 GB of memory and CUDA 12. Put [FFmpeg](https://ffmpeg.org) with NVENC on the `PATH`, and sign in to [Claude Code](https://code.claude.com/docs) or set `ANTHROPIC_API_KEY`.

```sh
vp install
cargo build --release --features cuda
vp run -r build
```

## Start

Open `http://127.0.0.1:4319` after this command:

```sh
vp run -r studio
```

The worker downloads each model on first use and checks its hash. To keep the data elsewhere or to use another port, add `--data-dir <folder>` or `--port <number>` to the command.

## Use Google Colab

1. Create an OAuth client of the type "Desktop app" in Google Cloud, and set `KIRIDASHI_COLAB_CLIENT_ID` and `KIRIDASHI_COLAB_CLIENT_SECRET`.
2. Build the worker on Linux with the same command, put it in a `.tar.gz`, and set `KIRIDASHI_COLAB_WORKER_URL` to its address and `KIRIDASHI_COLAB_WORKER_SHA256` to its SHA-256.
3. Start kiridashi, sign in to Colab from the studio, and choose Colab for a stage.

Files over 100 MiB are refused, so the source video stays on this computer.

## License

[AGPL-3.0](LICENSE)

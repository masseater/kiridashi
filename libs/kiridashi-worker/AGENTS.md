# kiridashi-worker

One executable with one subcommand per GPU stage. It reads the file given by `--manifest` and prints one JSON event per line.

- Installing the packages points Cargo at `.cache/target`, because msch reports sources that a build script copies to `target/`. It also sets `CMAKE_POLICY_VERSION_MINIMUM`, because CMake 4 refuses the build file of libsamplerate-sys without it.
- `src/protocol.rs` is generated from `@kiridashi/studio-schema`. Do not edit it.
- Standard output carries only events. Logs go to standard error.
- Exit code 86 means that the GPU ran out of memory. The executor then retries with half the batch.
- `kotoba-v2.2` loads the GGML file of v2.0, because v2.2 has no GGML file. Its word times use DTW over the top two layers, because whisper.cpp has no alignment heads for it.
- The separation weights run as F32, because candle-roformer has no FP16.
- `vlm` and `vlm-ask` start `llama-server` for the life of the subcommand. It comes from the folder `llama` next to the worker, or else from the `PATH`.
- llama.cpp samples a video of Qwen3-VL at 2 fps, so the chosen frames of a line are sent as a 2 fps video. The times that the model reads are therefore not the real ones.
- `probe` with a scene duration of 0 returns only the facts of the video.
- `src/catalog.rs` pins every model by revision and SHA-256. Change both together.

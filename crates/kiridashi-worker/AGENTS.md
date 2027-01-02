# kiridashi-worker

One executable with one subcommand per GPU stage. It reads the file given by `--manifest` and prints one JSON event per line.

- Installing the packages points Cargo at `.cache/target`, because msch reports sources that a build script copies to `target/`. It also sets `CMAKE_POLICY_VERSION_MINIMUM`, because CMake 4 refuses the build file of libsamplerate-sys without it.
- `src/protocol.rs` is generated from `@kiridashi/studio-schema`. Do not edit it.
- Standard output carries only events. Logs go to standard error.
- Exit code 86 means that the GPU ran out of memory. The executor then retries with half the batch.
- `kotoba-v2.2` loads the GGML file of v2.0, because v2.2 has no GGML file. Its word times use DTW over the top two layers, because whisper.cpp has no alignment heads for it.
- The separation weights run as F32, because candle-roformer has no FP16.
- mistralrs comes from Git, because the version on crates.io does not read UQFF 1.1.
- `probe` with a scene duration of 0 returns only the facts of the video.
- `src/catalog.rs` pins every model by revision and SHA-256. Change both together.

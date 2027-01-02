# kiridashi-studio

Starts the studio of `@kiridashi/server` and decides where its data, its worker and its pages are.

- `vp run studio:debug` starts a second studio on port 4320 with the debug worker and its own data.
- `release:windows` and `release:linux` build what the `publish` workflow puts in the GitHub Release. `src/release/downloads.ts` pins every download by SHA-256.
- CUDA stays on 12 and ONNX Runtime on 1.26, because its later GPU builds need CUDA 13.
- The worker runs only on GPUs of compute capability 8.0 or newer, so Colab's T4 cannot run it.
- The launcher downloads the Claude Agent SDK on first start, because its license does not allow shipping it.
- The Linux worker is built in Ubuntu 24.04, the system of Colab. A newer one would link a glibc that Colab lacks.
- `release:linux` is for a throwaway runner: it adds a 24 GB swap file with `sudo`, because one kernel file of mistralrs-paged-attn needs more memory than a GitHub runner has left.

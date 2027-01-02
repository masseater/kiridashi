# kiridashi-studio

Starts the studio of `@kiridashi/server` and decides where its data, its worker and its pages are.

- `vp run studio:debug` starts a second studio on port 4320 with the debug worker and its own data.
- `release:windows` and `release:linux` build what the `publish` workflow puts in the GitHub Release. `src/release/downloads.ts` pins every download by SHA-256.
- CUDA stays on 12 and ONNX Runtime on 1.26, because its later GPU builds need CUDA 13.
- GPU code is built for compute capability 7.5 for Colab's T4 and 8.0 for every newer GPU. Each further capability lengthens the build.
- The worker runs `llama-server` of the official llama.cpp release from the folder `llama` next to it. Never compile an engine for the vision model here: it took hours and more memory than a GitHub runner has.
- The launcher downloads the Claude Agent SDK on first start, because its license does not allow shipping it.
- The Linux worker is built in Ubuntu 24.04, the system of Colab. A newer one would link a glibc that Colab lacks.

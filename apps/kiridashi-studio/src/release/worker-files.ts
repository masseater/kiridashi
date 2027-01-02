import { Array as Arr, Effect, FileSystem, Path, String as Str, pipe } from "effect";

import type { ReleasePlatform } from "./downloads.ts";
import { releasePlaces } from "./release-places.ts";

/** @hime5 kiridashi-studio.release.worker-names */
const WORKERS = {
  "linux-x86_64": "kiridashi-worker",
  "windows-x86_64": "kiridashi-worker.exe",
};

/** @hime5 kiridashi-studio.release.libraries */
const LIBRARIES = {
  "linux-x86_64": [
    {
      from: "cuda/lib",
      names: [
        "libcublas.so.12",
        "libcublasLt.so.12",
        "libcudart.so.12",
        "libcufft.so.11",
        "libcurand.so.10",
        "libnvrtc.so.12",
        "libnvrtc-builtins.so.12.9",
      ],
    },
    {
      from: "cudnn/lib",
      names: [
        "libcudnn.so.9",
        "libcudnn_adv.so.9",
        "libcudnn_cnn.so.9",
        "libcudnn_engines_precompiled.so.9",
        "libcudnn_engines_runtime_compiled.so.9",
        "libcudnn_graph.so.9",
        "libcudnn_heuristic.so.9",
        "libcudnn_ops.so.9",
      ],
    },
    {
      from: "onnxruntime/lib",
      names: [
        "libonnxruntime.so.1",
        "libonnxruntime_providers_cuda.so",
        "libonnxruntime_providers_shared.so",
      ],
    },
  ],
  "windows-x86_64": [
    {
      from: "cuda/bin",
      names: [
        "cublas64_12.dll",
        "cublasLt64_12.dll",
        "cudart64_12.dll",
        "cufft64_11.dll",
        "curand64_10.dll",
        "nvrtc64_120_0.dll",
        "nvrtc-builtins64_129.dll",
      ],
    },
    {
      from: "cudnn/bin",
      names: [
        "cudnn64_9.dll",
        "cudnn_adv64_9.dll",
        "cudnn_cnn64_9.dll",
        "cudnn_engines_precompiled64_9.dll",
        "cudnn_engines_runtime_compiled64_9.dll",
        "cudnn_graph64_9.dll",
        "cudnn_heuristic64_9.dll",
        "cudnn_ops64_9.dll",
      ],
    },
    {
      from: "onnxruntime/lib",
      names: [
        "onnxruntime.dll",
        "onnxruntime_providers_cuda.dll",
        "onnxruntime_providers_shared.dll",
      ],
    },
    { from: "ffmpeg/bin", names: ["ffmpeg.exe", "ffprobe.exe"] },
    {
      from: "../runtime",
      names: ["msvcp140.dll", "vcomp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"],
    },
  ],
};

/** @hime5 kiridashi-studio.release.llama-files */
const LLAMA = {
  "linux-x86_64": {
    cpuPrefix: "libggml-cpu-",
    names: [
      "llama-server",
      "libllama-server-impl.so",
      "libllama-common.so.1",
      "libllama.so.1",
      "libmtmd.so.1",
      "libggml.so.1",
      "libggml-base.so.1",
      "libggml-cuda.so",
    ],
  },
  "windows-x86_64": {
    cpuPrefix: "ggml-cpu-",
    names: [
      "llama-server.exe",
      "llama-server-impl.dll",
      "llama-common.dll",
      "llama.dll",
      "mtmd.dll",
      "ggml.dll",
      "ggml-base.dll",
      "ggml-cuda.dll",
      "libomp.dll",
    ],
  },
};

/** @hime5 kiridashi-studio.release.license-files */
const LICENSES = {
  "linux-x86_64": [
    "cuda/LICENSE",
    "cudnn/LICENSE",
    "onnxruntime/LICENSE",
    "onnxruntime/ThirdPartyNotices.txt",
  ],
  "windows-x86_64": [
    "cuda/LICENSE",
    "cudnn/LICENSE",
    "ffmpeg/LICENSE",
    "ffmpeg/README.txt",
    "llama/LICENSE-LLVM-OpenMP",
    "onnxruntime/LICENSE",
    "onnxruntime/ThirdPartyNotices.txt",
  ],
};

const copyLlama = Effect.fn(function* copyLlama(platform: ReleasePlatform, into: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { toolkit } = yield* releasePlaces(platform);
  const { cpuPrefix, names } = LLAMA[platform];
  const from = path.join(toolkit, "llama");
  const found = yield* fs.readDirectory(from);
  const cpus = pipe(
    found,
    Arr.filter((name) => pipe(name, Str.startsWith(cpuPrefix))),
  );
  yield* fs.makeDirectory(into, { recursive: true });
  yield* Effect.forEach(
    [...names, ...cpus],
    (name) => fs.copyFile(path.join(from, name), path.join(into, name)),
    { concurrency: 1, discard: true },
  );
});

/** @stability unstable */
export const copyWorker = Effect.fn(function* copyWorker(platform: ReleasePlatform, into: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { built, toolkit } = yield* releasePlaces(platform);
  yield* fs.makeDirectory(into, { recursive: true });
  yield* fs.copyFile(path.join(built, WORKERS[platform]), path.join(into, WORKERS[platform]));
  yield* Effect.forEach(
    LIBRARIES[platform],
    ({ from, names }) =>
      Effect.forEach(
        names,
        (name) => fs.copyFile(path.join(toolkit, from, name), path.join(into, name)),
        { concurrency: 1, discard: true },
      ),
    { concurrency: 1, discard: true },
  );
  yield* copyLlama(platform, path.join(into, "llama"));
});

/** @stability unstable */
export const copyLicenses = Effect.fn(function* copyLicenses(
  platform: ReleasePlatform,
  into: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { app, repository, toolkit } = yield* releasePlaces(platform);
  yield* fs.makeDirectory(into, { recursive: true });
  yield* fs.copyFile(path.join(repository, "LICENSE"), path.join(into, "kiridashi-LICENSE"));
  const llama = "llama.cpp-LICENSE";
  yield* fs.copyFile(path.join(app, "release", llama), path.join(into, llama));
  yield* Effect.forEach(
    LICENSES[platform],
    (file) => {
      const name = pipe(file, Str.replace("/", "-"));
      return fs.copyFile(path.join(toolkit, file), path.join(into, name));
    },
    { concurrency: 1, discard: true },
  );
});

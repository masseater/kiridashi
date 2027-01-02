import { Array as Arr, Effect, FileSystem, Path, Record, Schema, pipe } from "effect";

import { fetchChecked } from "./fetch-checked.ts";
import type { Download } from "./fetch-checked.ts";

/** @hime5 kiridashi-studio.release.cuda-base */
const CUDA = "https://developer.download.nvidia.com/compute/cuda/redist";

/** @hime5 kiridashi-studio.release.cudnn-base */
const CUDNN = "https://developer.download.nvidia.com/compute/cudnn/redist/cudnn";

/** @hime5 kiridashi-studio.release.onnxruntime-base */
const ONNXRUNTIME = "https://github.com/microsoft/onnxruntime/releases/download/v1.26.0";

/** @hime5 kiridashi-studio.release.ffmpeg-base */
const FFMPEG = "https://github.com/GyanD/codexffmpeg/releases/download/9.1";

/** @hime5 kiridashi-studio.release.llama-base */
const LLAMA = "https://github.com/ggml-org/llama.cpp/releases/download/b13863/llama-b13863-bin";

/** @hime5 kiridashi-studio.release.cuda-manifest */
const MANIFEST = {
  url: `${CUDA}/redistrib_12.9.1.json`,
  sha256: "8335301010b0023ee1ff61eb11e2600ca62002d76780de4089011ad77e0c7630",
};

/** @hime5 kiridashi-studio.release.cuda-components */
const COMPONENTS = [
  "cuda_nvcc",
  "cuda_cudart",
  "cuda_cccl",
  "cuda_cuxxfilt",
  "cuda_nvml_dev",
  "cuda_nvprune",
  "cuda_nvrtc",
  "cuda_profiler_api",
  "libcublas",
  "libcufft",
  "libcurand",
];

/** @hime5 kiridashi-studio.release.other-downloads */
const OTHERS = {
  "linux-x86_64": [
    {
      into: "cudnn",
      strip: "1",
      url: `${CUDNN}/linux-x86_64/cudnn-linux-x86_64-9.12.0.46_cuda12-archive.tar.xz`,
      sha256: "21fad1b3a8a3db018868184b2082bd492633ae5101752432d655782bd108b19e",
    },
    {
      into: "onnxruntime",
      strip: "1",
      url: `${ONNXRUNTIME}/onnxruntime-linux-x64-gpu-1.26.0.tgz`,
      sha256: "cb7df7ee2ca0f962c7ce7c839aeae36223d146a91fb4646d62fb0046f297479f",
    },
    {
      into: "llama",
      strip: "1",
      url: `${LLAMA}-ubuntu-cuda-12.8-x64.tar.gz`,
      sha256: "672cec08ca4ee29c6b515e8df9efad26f0389f6ef206d336adecdf9649487f4c",
    },
  ],
  "windows-x86_64": [
    {
      into: "cudnn",
      strip: "1",
      url: `${CUDNN}/windows-x86_64/cudnn-windows-x86_64-9.12.0.46_cuda12-archive.zip`,
      sha256: "47e83e940946a13d9707cbdde6886b8750110185354e8a3d9b5e9de52e4bec2e",
    },
    {
      into: "onnxruntime",
      strip: "1",
      url: `${ONNXRUNTIME}/onnxruntime-win-x64-gpu-1.26.0.zip`,
      sha256: "1133b1bcb0fb6f82b1c5b470b7cc15f9080a58b27dbc7b579a1fd63125ec2a15",
    },
    {
      into: "llama",
      strip: "0",
      url: `${LLAMA}-win-cuda-12.4-x64.zip`,
      sha256: "0758da7cabce64e794b13924621d582fef2090f2932361d761934029dec5ab2e",
    },
    {
      into: "ffmpeg",
      strip: "1",
      url: `${FFMPEG}/ffmpeg-9.1-essentials_build.zip`,
      sha256: "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd",
    },
  ],
} as const satisfies Record<string, readonly Download[]>;

/** @stability unstable */
export type ReleasePlatform = keyof typeof OTHERS;

/** @hime5 kiridashi-studio.release.cuda-archive */
const Archive = Schema.Struct({ relative_path: Schema.String, sha256: Schema.String });

/** @hime5 kiridashi-studio.release.cuda-manifest-schema */
const Manifest = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json));

/** @hime5 kiridashi-studio.release.cuda-component */
const Component = Schema.Struct({ "linux-x86_64": Archive, "windows-x86_64": Archive });

/** @stability unstable */
export const downloadsFor = Effect.fn(function* downloadsFor(
  platform: ReleasePlatform,
  directory: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = yield* fetchChecked(MANIFEST, directory);
  const manifest = yield* pipe(
    fs.readFileString(path.join(directory, file)),
    Effect.flatMap(Schema.decodeEffect(Manifest)),
  );
  const cuda = yield* Effect.forEach(
    COMPONENTS,
    (name) =>
      pipe(
        Record.get(manifest, name),
        (found) => Effect.fromOption(found),
        Effect.flatMap(Schema.decodeUnknownEffect(Component)),
        Effect.map(({ [platform]: { relative_path: place, sha256 } }) => ({
          into: "cuda",
          strip: "1" as const,
          url: `${CUDA}/${place}`,
          sha256,
        })),
      ),
    { concurrency: 1 },
  );
  const others: readonly Download[] = OTHERS[platform];
  return Arr.appendAll(cuda, others);
});

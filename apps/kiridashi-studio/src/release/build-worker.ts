import { run } from "@r_masseater/node-repo/process";
import { Array as Arr, Config, Effect, Path, Record } from "effect";

import type { ReleasePlatform } from "./downloads.ts";
import { releasePlaces } from "./release-places.ts";

/** @hime5 kiridashi-studio.release.linux-image */
const LINUX_IMAGE = "ubuntu:24.04";

/** @hime5 kiridashi-studio.release.linux-steps */
const LINUX_STEPS = [
  "apt-get update",
  "apt-get install -y --no-install-recommends build-essential ca-certificates cmake git libclang-dev libssl-dev pkg-config",
  "git config --global --add safe.directory '*'",
  'export PATH="$CUDA_HOME/bin:$HOME/.cargo/bin:$PATH"',
  "cargo build --release --locked -p kiridashi-worker --features cuda",
];

/** @hime5 kiridashi-studio.release.linux-swap */
const SWAP_STEPS = [
  "fallocate -l 24G /kiridashi.swap",
  "chmod 600 /kiridashi.swap",
  "mkswap /kiridashi.swap",
  "swapon /kiridashi.swap",
];

const linuxSettings = (toolkit: string): Readonly<Record<string, string>> => {
  const cuda = `${toolkit}/cuda`;
  const libraries = `${cuda}/lib`;
  const stubs = `${libraries}/stubs`;
  return {
    DEBIAN_FRONTEND: "noninteractive",
    CUDA_HOME: cuda,
    CUDA_PATH: cuda,
    CUDACXX: `${cuda}/bin/nvcc`,
    CUDA_COMPUTE_CAP: "80",
    CMAKE_CUDA_ARCHITECTURES: "80",
    GGML_NATIVE: "OFF",
    LIBRARY_PATH: `${libraries}:${stubs}`,
    LD_LIBRARY_PATH: libraries,
    ORT_LIB_PATH: `${toolkit}/onnxruntime/lib`,
    ORT_PREFER_DYNAMIC_LINK: "1",
    RUSTFLAGS: `-L native=${libraries} -L native=${stubs} -C link-arg=-Wl,-rpath,$ORIGIN`,
  };
};

const buildOnLinux = Effect.fn(function* buildOnLinux(toolkit: string) {
  const { repository } = yield* releasePlaces("linux-x86_64");
  const home = yield* Config.String("HOME");
  const settings = { ...linuxSettings(toolkit), HOME: home };
  const given = Arr.flatMap(Record.toEntries(settings), ([name, value]) => [
    "-e",
    `${name}=${value}`,
  ]);
  const volumes = Arr.flatMap([repository, home], (place) => ["-v", `${place}:${place}`]);
  const inside = ["-w", repository, LINUX_IMAGE, "bash", "-c", Arr.join(LINUX_STEPS, " && ")];
  yield* run("sudo", ["sh", "-c", Arr.join(SWAP_STEPS, " && ")]);
  yield* run("docker", ["run", "--rm", ...volumes, ...given, ...inside], { show: true });
});

const buildOnWindows = Effect.fn(function* buildOnWindows(toolkit: string) {
  const path = yield* Path.Path;
  const { app, repository, runtime } = yield* releasePlaces("windows-x86_64");
  const script = path.join(app, "release", "build-worker.cmd");
  yield* run("cmd", ["/d", "/c", script], {
    cwd: repository,
    env: { TOOLKIT: toolkit, RUNTIME: runtime },
    show: true,
  });
});

/** @hime5 kiridashi-studio.release.worker-builds */
const BUILDS = { "linux-x86_64": buildOnLinux, "windows-x86_64": buildOnWindows };

/** @stability unstable */
export const buildWorker = Effect.fn(function* buildWorker(
  platform: ReleasePlatform,
  toolkit: string,
) {
  yield* BUILDS[platform](toolkit);
});

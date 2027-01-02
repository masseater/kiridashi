import { localDirectory } from "@r_masseater/node-repo/local-state";
import { run } from "@r_masseater/node-repo/process";
import { Effect, FileSystem, Path } from "effect";

import { downloadsFor } from "./downloads.ts";
import type { ReleasePlatform } from "./downloads.ts";
import { fetchChecked } from "./fetch-checked.ts";
import type { Download } from "./fetch-checked.ts";
import { releasePlaces } from "./release-places.ts";

/** @hime5 kiridashi-studio.release.tar */
const TAR = {
  "linux-x86_64": "tar",
  "windows-x86_64": String.raw`C:\Windows\System32\tar.exe`,
};

/** @hime5 kiridashi-studio.release.downloads-at-once */
const DOWNLOADS_AT_ONCE = 3;

const linkLibraries = Effect.fn(function* linkLibraries(cuda: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* fs.symlink("lib", path.join(cuda, "lib64"));
});

/** @hime5 kiridashi-studio.release.adjust-toolkit */
const ADJUST = {
  "linux-x86_64": linkLibraries,
  "windows-x86_64": (): Effect.Effect<void> => Effect.void,
};

/** @stability unstable */
export const toolkitFor = Effect.fn(function* toolkitFor(platform: ReleasePlatform) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { cache, toolkitName } = yield* releasePlaces(platform);
  const unpack = Effect.fn(function* unpack(download: Download, directory: string) {
    const file = yield* fetchChecked(download, directory);
    yield* fs.makeDirectory(path.join(directory, download.into), { recursive: true });
    const strip = `--strip-components=${download.strip}`;
    yield* run(TAR[platform], ["-xf", file, "-C", download.into, strip], { cwd: directory });
    yield* fs.remove(path.join(directory, file));
  });
  return yield* localDirectory({
    in: cache,
    name: toolkitName,
    fill: Effect.fn(function* fill(directory: string) {
      const downloads = yield* downloadsFor(platform, directory);
      yield* Effect.forEach(downloads, (download) => unpack(download, directory), {
        concurrency: DOWNLOADS_AT_ONCE,
        discard: true,
      });
      yield* ADJUST[platform](path.join(directory, "cuda"));
    }),
  });
});

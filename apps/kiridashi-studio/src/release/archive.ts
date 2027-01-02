import { run } from "@r_masseater/node-repo/process";
import { Effect, FileSystem, Path } from "effect";

import { copyApp } from "./copy-app.ts";
import type { ReleasePlatform } from "./downloads.ts";
import { releasePlaces } from "./release-places.ts";
import { copyLicenses, copyWorker } from "./worker-files.ts";

const emptied = Effect.fn(function* emptied(directory: string) {
  const fs = yield* FileSystem.FileSystem;
  yield* fs.remove(directory, { recursive: true, force: true });
  yield* fs.makeDirectory(directory, { recursive: true });
});

const stagedFor = Effect.fn(function* stagedFor(platform: ReleasePlatform, name: string) {
  const path = yield* Path.Path;
  const { app, cache } = yield* releasePlaces(platform);
  const staged = path.join(cache, name);
  const assets = path.join(app, "release-assets");
  yield* Effect.forEach([staged, assets], emptied, { concurrency: 1, discard: true });
  yield* copyLicenses(platform, path.join(staged, "licenses"));
  return { assets, cache, staged };
});

/** @hime5 kiridashi-studio.release.windows-archive */
const archiveWindows = Effect.gen(function* archiveWindows() {
  const path = yield* Path.Path;
  const name = "kiridashi-windows-x86_64";
  const { assets, cache, staged } = yield* stagedFor("windows-x86_64", name);
  yield* copyApp(staged);
  yield* copyWorker("windows-x86_64", path.join(staged, "bin"));
  yield* run("7z", ["a", "-tzip", path.join(assets, `${name}.zip`), name], {
    cwd: cache,
    show: true,
  });
});

/** @hime5 kiridashi-studio.release.linux-archive */
const archiveLinux = Effect.gen(function* archiveLinux() {
  const path = yield* Path.Path;
  const name = "kiridashi-worker-linux-x86_64";
  const { assets, staged } = yield* stagedFor("linux-x86_64", name);
  yield* copyWorker("linux-x86_64", staged);
  const archive = path.join(assets, `${name}.tar.gz`);
  yield* run("tar", ["-czf", archive, "-C", staged, "."], { show: true });
});

/**
 * @hime5 kiridashi-studio.release.archives
 * @stability unstable
 */
export const ARCHIVES = { "linux-x86_64": archiveLinux, "windows-x86_64": archiveWindows };

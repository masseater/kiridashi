import { Config, Effect, Option, Path, pipe } from "effect";

/** @hime5 kiridashi-studio.worker-platform */
const workerPlatform = Config.String("OS").pipe(Config.withDefault(""));

/**
 * @hime5 kiridashi-studio.default-data-directory
 * @stability unstable
 */
export const defaultDataDirectory = Effect.gen(function* defaultDataDirectory() {
  const path = yield* Path.Path;
  const appData = yield* Config.option(Config.String("LOCALAPPDATA"));
  const home = yield* Config.String("USERPROFILE").pipe(Config.orElse(() => Config.String("HOME")));
  const parent = pipe(
    appData,
    Option.getOrElse(() => path.join(home, ".local", "share")),
  );
  return path.join(parent, "kiridashi");
});

const repositoryOf = (path: Path.Path): string => path.join(import.meta.dirname, "../../..");

/**
 * @hime5 kiridashi-studio.default-worker
 * @stability unstable
 */
export const defaultWorker = Effect.gen(function* defaultWorker() {
  const path = yield* Path.Path;
  const platform = yield* workerPlatform;
  const directory = path.join(repositoryOf(path), ".cache", "target", "release");
  if (platform === "Windows_NT") {
    return path.join(directory, "kiridashi-worker.exe");
  }
  return path.join(directory, "kiridashi-worker");
});

/**
 * @hime5 kiridashi-studio.default-web-root
 * @stability unstable
 */
export const defaultWebRoot = Effect.gen(function* defaultWebRoot() {
  const path = yield* Path.Path;
  return path.join(repositoryOf(path), "apps", "kiridashi-web", "dist", "client");
});

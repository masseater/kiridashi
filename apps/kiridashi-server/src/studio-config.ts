import type { ColabOAuthClient, ColabSettings } from "@kiridashi/executor";
import { Array as Arr, Config, Effect, Option, Path, pipe } from "effect";

/** @hime5 kiridashi.server.home-directory */
const homeDirectory = Config.String("USERPROFILE").pipe(Config.orElse(() => Config.String("HOME")));

/** @hime5 kiridashi.server.worker-platform */
const workerPlatform = Config.String("OS").pipe(Config.withDefault(""));

/**
 * @hime5 kiridashi.server.default-data-directory
 * @stability unstable
 */
export const defaultDataDirectory = Effect.gen(function* defaultDataDirectory() {
  const path = yield* Path.Path;
  const appData = yield* Config.option(Config.String("LOCALAPPDATA"));
  const home = yield* homeDirectory;
  const parent = pipe(
    appData,
    Option.getOrElse(() => path.join(home, ".local", "share")),
  );
  return path.join(parent, "kiridashi");
});

const repositoryOf = (path: Path.Path): string => path.join(import.meta.dirname, "../../..");

/**
 * @hime5 kiridashi.server.default-worker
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
 * @hime5 kiridashi.server.default-web-root
 * @stability unstable
 */
export const defaultWebRoot = Effect.gen(function* defaultWebRoot() {
  const path = yield* Path.Path;
  return path.join(repositoryOf(path), "apps", "kiridashi-web", "dist", "client");
});

/**
 * @hime5 kiridashi.server.movie-folders
 * @stability unstable
 */
export const movieFolders = Effect.gen(function* movieFolders() {
  const path = yield* Path.Path;
  const home = yield* homeDirectory;
  return pipe(
    ["Videos", "Movies", "Downloads", "Desktop"],
    Arr.map((folder) => path.join(home, folder)),
  );
});

/** @hime5 kiridashi.server.oauth-client */
export const oauthClient: Config.Config<ColabOAuthClient["Service"]> = Config.option(
  Config.all({
    clientId: Config.NonEmptyString("KIRIDASHI_COLAB_CLIENT_ID"),
    clientSecret: Config.Redacted("KIRIDASHI_COLAB_CLIENT_SECRET"),
  }),
);

/** @hime5 kiridashi.server.remote-worker */
export const remoteWorker: Config.Config<ColabSettings["Service"]["worker"]> = Config.option(
  Config.all({
    archiveUrl: Config.NonEmptyString("KIRIDASHI_COLAB_WORKER_URL"),
    sha256: Config.NonEmptyString("KIRIDASHI_COLAB_WORKER_SHA256"),
  }),
);

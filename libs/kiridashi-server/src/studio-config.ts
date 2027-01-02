import type { ColabOAuthClient, ColabSettings } from "@kiridashi/executor";
import { Array as Arr, Config, Effect, Path, pipe } from "effect";

/** @hime5 kiridashi.server.home-directory */
const homeDirectory = Config.String("USERPROFILE").pipe(Config.orElse(() => Config.String("HOME")));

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

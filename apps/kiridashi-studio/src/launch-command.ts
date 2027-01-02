import { Effect, Option, Path, pipe } from "effect";
import { Command } from "effect/cli";
import { Digest } from "effect/crypto";

import { fetchAgentSdk } from "./agent-sdk.ts";
import { defaultDataDirectory } from "./default-places.ts";
import { openBrowser } from "./open-browser.ts";
import { placeFlags } from "./place-flags.ts";

/**
 * @hime5 kiridashi-studio.launch.command
 * @stability unstable
 */
export const command = Command.make(
  "kiridashi",
  placeFlags,
  Effect.fn(function* launch({ dataDir, port }) {
    const path = yield* Path.Path;
    const app = import.meta.dirname;
    const fallbackData = yield* defaultDataDirectory;
    const places = {
      dataDirectory: pipe(
        dataDir,
        Option.getOrElse(() => fallbackData),
      ),
      workerPath: path.join(app, "..", "bin", "kiridashi-worker.exe"),
      webRoot: path.join(app, "..", "web"),
      port,
    };
    yield* fetchAgentSdk(app);
    const { serve } = yield* Effect.promise(() => import("./serve.ts"));
    const opened = openBrowser(`http://127.0.0.1:${String(port)}`);
    return yield* serve(places, Effect.ignore(opened, { log: "Warn" }));
  }),
).pipe(Command.provide(Digest.layerWebCrypto));

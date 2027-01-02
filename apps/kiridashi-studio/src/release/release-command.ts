import { Effect } from "effect";
import { Argument, Command } from "effect/cli";

import { ARCHIVES } from "./archive.ts";
import { buildWorker } from "./build-worker.ts";
import { toolkitFor } from "./toolkit.ts";

/**
 * @hime5 kiridashi-studio.release.command
 * @stability unstable
 */
export const command = Command.make(
  "kiridashi-release",
  { platform: Argument.Literals("platform", ["linux-x86_64", "windows-x86_64"]) },
  Effect.fn(function* release({ platform }) {
    const toolkit = yield* toolkitFor(platform);
    yield* buildWorker(platform, toolkit);
    yield* ARCHIVES[platform];
  }),
);

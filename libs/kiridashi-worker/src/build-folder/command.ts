import { Effect, FileSystem, Path, String as Str, pipe } from "effect";
import { Command } from "effect/cli";

/** @hime5 kiridashi-worker.build-folder.setting */
const SETTING =
  '[build]\ntarget-dir = ".cache/target"\n\n[env]\nCMAKE_POLICY_VERSION_MINIMUM = "3.5"\n';

/**
 * @stability unstable
 * @hime5 kiridashi-worker.build-folder.command
 */
export const command = Command.make(
  "build-folder",
  {},
  Effect.fn(function* keepBuildFolder() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const config = path.join(import.meta.dirname, "../../../..", ".cargo", "config.toml");
    const settings = yield* pipe(
      fs.readFileString(config),
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed("")),
    );
    if (!pipe(settings, Str.includes(SETTING))) {
      yield* fs.makeDirectory(path.dirname(config), { recursive: true });
      yield* fs.writeFileString(config, `${SETTING}\n${settings}`);
    }
  }),
);

import { run } from "@r_masseater/node-repo/process";
import { isServing } from "@r_masseater/quinvaro";
import { Console, Effect, FileSystem, Path, Schema } from "effect";
import { Command } from "effect/cli";
import { HttpClient } from "effect/http";
import { ChildProcess } from "effect/process";

/** @hime5 kiridashi-studio.check.address */
const ADDRESS = "http://127.0.0.1:4329/api/overview";

/** @hime5 kiridashi-studio.check.tagged-error */
const taggedError = Schema.TaggedError;

export class NotStarted extends taggedError<NotStarted, { readonly brand: unique symbol }>()(
  "NotStarted",
  { message: Schema.String },
) {}

const unpacked = Effect.fn(function* unpacked() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectory();
  const archive = path.resolve("release-assets", "kiridashi-windows-x86_64.7z");
  yield* run("7z", ["x", `-o${directory}`, archive]);
  return path.join(directory, "kiridashi-windows-x86_64");
});

const launched = Effect.fn(function* launched(app: string) {
  const path = yield* Path.Path;
  const given = ["--port", "4329", "--data-dir", path.join(app, "data")];
  return yield* ChildProcess.make("cmd", ["/d", "/c", path.join(app, "kiridashi.cmd"), ...given], {
    stdin: "ignore",
    stdout: "inherit",
    stderr: "inherit",
  });
});

/**
 * @hime5 kiridashi-studio.check.command
 * @stability unstable
 */
export const command = Command.make(
  "kiridashi-check-release",
  {},
  Effect.fn(function* check() {
    const path = yield* Path.Path;
    const app = yield* unpacked();
    yield* run(path.join(app, "bin", "kiridashi-worker.exe"), ["--help"], { show: true });
    yield* run(path.join(app, "bin", "llama", "llama-server.exe"), ["--version"], { show: true });
    yield* launched(app);
    const hasStarted = yield* isServing(HttpClient.get(ADDRESS), {
      timeout: "5 minutes",
      poll: "1 second",
    });
    if (!hasStarted) {
      return yield* NotStarted.make({ message: `${ADDRESS} が応答しない` });
    }
    return yield* Console.log(`${ADDRESS} が応答した`);
  }, Effect.scoped),
);

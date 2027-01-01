import { Effect, FileSystem, Path, Schema, Stream, String as Str, pipe } from "effect";
import type { Option, Schema as SchemaTypes } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import type { ProgressListener } from "./stage-executor.ts";
import { WorkerBinary } from "./worker-binary.ts";
import { WorkerError } from "./worker-error.ts";
import { isOutOfMemory, lastResult } from "./worker-output.ts";

/** @hime5 kiridashi.executor.log-length */
const LOG_LENGTH = 4000;

/** @hime5 kiridashi.executor.success-exit */
const SUCCESS = 0;

/** @hime5 kiridashi.executor.encode-manifest */
const encodeManifest = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

const writeManifest = Effect.fn(function* writeManifest(manifest: SchemaTypes.Json) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "kiridashi-" });
  const file = path.join(directory, "manifest.json");
  const text = yield* encodeManifest(manifest);
  yield* fs.writeFileString(file, text);
  return file;
});

const tailOf = <Err, Req>(
  output: Stream.Stream<Uint8Array, Err, Req>,
): Effect.Effect<string, Err, Req> =>
  pipe(
    output,
    Stream.decodeText(),
    Stream.runFold(
      () => "",
      (log, text) => Str.takeRight(LOG_LENGTH)(log + text),
    ),
  );

const spawnWorker = Effect.fn(function* spawnWorker(
  subcommand: string,
  manifest: SchemaTypes.Json,
  onProgress: ProgressListener,
) {
  const binary = yield* WorkerBinary;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const file = yield* writeManifest(manifest);
  const worker = yield* spawner.spawn(
    ChildProcess.make(binary.path, [subcommand, "--manifest", file], {
      env: { KIRIDASHI_MODEL_DIR: binary.modelDirectory },
      extendEnv: true,
      stdin: "ignore",
      killSignal: "SIGKILL",
      windowsHide: true,
    }),
  );
  return yield* Effect.all(
    {
      result: pipe(worker.stdout, Stream.decodeText(), Stream.splitLines, (lines) =>
        lastResult(lines, onProgress),
      ),
      log: tailOf(worker.stderr),
      exitCode: worker.exitCode,
    },
    { concurrency: "unbounded" },
  );
});

/** @stability unstable */
export const runWorker = Effect.fn(function* runWorker(
  subcommand: string,
  manifest: SchemaTypes.Json,
  onProgress: ProgressListener,
) {
  const { result, log, exitCode } = yield* pipe(
    spawnWorker(subcommand, manifest, onProgress),
    Effect.scoped,
    Effect.mapError(({ message }) =>
      WorkerError.make({
        message: `kiridashi-worker ${subcommand} could not run: ${message}`,
        isOutOfMemory: false,
      }),
    ),
  );
  if (exitCode !== SUCCESS) {
    return yield* WorkerError.make({
      message: `kiridashi-worker ${subcommand} exited with ${String(exitCode)}: ${log}`,
      isOutOfMemory: isOutOfMemory(exitCode, log),
    });
  }
  return result satisfies Option.Option<unknown>;
});

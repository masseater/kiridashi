import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { Context, Deferred, Effect, Fiber, FileSystem, Layer, pipe } from "effect";

import {
  LocalExecutor,
  LocalSubprocessExecutor,
  StagingArea,
  WorkerBinary,
  inputReference,
  outputReference,
} from "./index.ts";
import type { StageJobRequest } from "./stage-executor.ts";

/** @hime5 kiridashi.local.test.script-mode */
const SCRIPT_MODE = 0o755;

/** @hime5 kiridashi.local.test.worker-script */
const WORKER_SCRIPT = `#!/bin/sh
directory=$(dirname "$0")
case "$1" in
  separate) cp "$3" "$directory/seen.json"; echo '{"type":"result","payload":{"ok":true}}' ;;
  embed) echo 'CUDA_ERROR_OUT_OF_MEMORY' >&2; exit 1 ;;
  vlm) echo '{"type":"progress","percent":1,"detail":"'$$'"}'; exec sleep 60 ;;
  *) echo 'broken input' >&2; exit 3 ;;
esac
`;

class WorkDirectory extends Context.Service<WorkDirectory, { readonly path: string }>()(
  "@kiridashi/executor/local-executor.test/WorkDirectory",
) {}

/** @hime5 kiridashi.local.test.machine */
const machine = Layer.effectContext(
  Effect.gen(function* machine_() {
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();
    const path = `${directory}/worker`;
    yield* fs.writeFileString(path, WORKER_SCRIPT, { mode: SCRIPT_MODE });
    return Context.make(WorkerBinary, { path, modelDirectory: directory }).pipe(
      Context.add(StagingArea, { newPath: Effect.succeed("/staging/1.part") }),
      Context.add(WorkDirectory, { path: directory }),
    );
  }),
);

/** @hime5 kiridashi.local.test.executor */
const executor = LocalSubprocessExecutor.pipe(
  Layer.provideMerge(machine),
  Layer.provideMerge(nodeServices),
);

const requestFor = (
  stage: (typeof StageJobRequest.Type)["stage"],
): typeof StageJobRequest.Type => ({
  stage,
  chunkKey: "0",
  manifestJson: {
    audioFlacPath: inputReference("audio.flac"),
    outputChunkFlacPath: outputReference("vocals.flac"),
  },
  inputFiles: [{ logicalName: "audio.flac", localPath: "/media/a.flac", byteLength: 1 }],
  expectedOutputs: ["vocals.flac"],
});

const ignoreProgress = (): Effect.Effect<void> => Effect.void;

layer(executor)("the local worker process", (it) => {
  it.effect("gets real paths in place of the names of its files", () =>
    Effect.gen(function* realPaths() {
      const { execute } = yield* LocalExecutor;
      const { path } = yield* WorkDirectory;
      const { readFileString } = yield* FileSystem.FileSystem;
      const { resultJson, outputTempPaths } = yield* execute(
        requestFor("separate"),
        ignoreProgress,
      );
      const seen = yield* readFileString(`${path}/seen.json`);

      expect([resultJson, outputTempPaths]).toStrictEqual([
        { ok: true },
        { "vocals.flac": "/staging/1.part" },
      ]);
      expect(seen).toBe(
        `{"audioFlacPath":"/media/a.flac","outputChunkFlacPath":"/staging/1.part"}`,
      );
    }),
  );

  it.effect("turns a GPU memory error into a retryable one, and no other exit", () =>
    Effect.gen(function* failures() {
      const { execute } = yield* LocalExecutor;
      const full = yield* pipe(execute(requestFor("embed"), ignoreProgress), Effect.flip);
      const broken = yield* pipe(execute(requestFor("transcribe"), ignoreProgress), Effect.flip);

      expect([full.reason, full.retryable]).toStrictEqual(["CUDA_OOM", true]);
      expect([broken.reason, broken.retryable]).toStrictEqual(["WORKER_NONZERO_EXIT", false]);
      expect(broken.message).toContain("broken input");
    }),
  );
});

layer(executor)("an interrupted stage", (it) => {
  it.effect("kills its worker process", () =>
    Effect.gen(function* interrupted() {
      const { execute } = yield* LocalExecutor;
      const { exists } = yield* FileSystem.FileSystem;
      const started = yield* Deferred.make<string>();
      const listen = (_percent: number, detail: string): Effect.Effect<void> =>
        pipe(Deferred.succeed(started, detail), Effect.asVoid);
      const running = yield* pipe(execute(requestFor("vlm"), listen), Effect.forkChild);
      const pid = yield* Deferred.await(started);
      const wasAlive = yield* exists(`/proc/${pid}`);
      yield* Fiber.interrupt(running);
      const isAlive = yield* exists(`/proc/${pid}`);

      expect([wasAlive, isAlive]).toStrictEqual([true, false]);
    }),
  );
});

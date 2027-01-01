import { Array as Arr, Boolean as Bool, Context, Effect, Layer, pipe } from "effect";

import { pathsByName, subcommandOf, withPaths } from "./manifest-files.ts";
import type { NamedPath } from "./manifest-files.ts";
import { StageExecutionError } from "./stage-error.ts";
import type { ProgressListener, StageExecution, StageJobRequest } from "./stage-executor.ts";
import { StagingArea } from "./staging-area.ts";
import type { WorkerError } from "./worker-error.ts";
import { runWorker } from "./worker-process.ts";

export class LocalExecutor extends Context.Service<LocalExecutor, StageExecution>()(
  "@kiridashi/executor/local-executor/LocalExecutor",
) {}

type JobStage = (typeof StageJobRequest.Type)["stage"];

const toStageError =
  (stage: JobStage) =>
  ({ message, isOutOfMemory }: WorkerError): StageExecutionError =>
    StageExecutionError.make({
      stage,
      backend: "local",
      reason: Bool.match(isOutOfMemory, {
        onTrue: () => "CUDA_OOM",
        onFalse: () => "WORKER_NONZERO_EXIT",
      }),
      message,
      retryable: isOutOfMemory,
    });

const stagePath = Effect.fn(function* stagePath(logicalName: string) {
  const staging = yield* StagingArea;
  return { logicalName, path: yield* staging.newPath } satisfies NamedPath;
});

const executeLocally = Effect.fn(function* executeLocally(
  request: typeof StageJobRequest.Type,
  onProgress: ProgressListener,
) {
  const { stage, manifestJson, inputFiles, expectedOutputs } = request;
  const inputs = pipe(
    inputFiles,
    Arr.map(({ logicalName, localPath }) => ({ logicalName, path: localPath })),
  );
  const outputs = yield* Effect.forEach(expectedOutputs, (name) => stagePath(name), {
    concurrency: 1,
  });
  const result = yield* pipe(
    runWorker(subcommandOf(request), withPaths(manifestJson, inputs, outputs), onProgress),
    Effect.mapError(toStageError(stage)),
  );
  const resultJson = yield* Effect.fromOption(result, () =>
    StageExecutionError.make({
      stage,
      backend: "local",
      reason: "SCHEMA_MISMATCH",
      message: "kiridashi-worker ended without a result",
      retryable: false,
    }),
  );
  return {
    executedBackend: "local" as const,
    resultJson,
    outputTempPaths: pathsByName(outputs),
  };
});

/**
 * @hime5 kiridashi.executor.local-layer
 * @stability unstable
 */
export const LocalSubprocessExecutor = Layer.effect(
  LocalExecutor,
  Effect.gen(function* LocalSubprocessExecutor() {
    const context = yield* Effect.context<Effect.Services<ReturnType<typeof executeLocally>>>();
    return {
      execute: Effect.fn(function* execute(
        request: typeof StageJobRequest.Type,
        onProgress: ProgressListener,
      ) {
        return yield* executeLocally(request, onProgress);
      }, Effect.provide(context)),
    };
  }),
);

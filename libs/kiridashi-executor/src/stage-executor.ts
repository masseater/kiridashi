import { BackendKind, GpuStageName, NonNegativeMs } from "@kiridashi/studio-schema";
import { Context, Schema } from "effect";
import type { Effect } from "effect";

import type { StageExecutionError } from "./stage-error.ts";

/** @hime5 kiridashi.executor.mebibyte */
const MEBIBYTE = 1_048_576;

/** @hime5 kiridashi.executor.remote-upload-mebibytes */
const REMOTE_UPLOAD_MEBIBYTES = 100;

/** @hime5 kiridashi.executor.max-remote-upload-bytes */
export const MAX_REMOTE_UPLOAD_BYTES = REMOTE_UPLOAD_MEBIBYTES * MEBIBYTE;

/** @hime5 kiridashi.executor.stage-input-file */
export const StageInputFile = Schema.Struct({
  logicalName: Schema.NonEmptyString,
  localPath: Schema.NonEmptyString,
  byteLength: NonNegativeMs,
});

/** @hime5 kiridashi.executor.stage-job-request */
export const StageJobRequest = Schema.Struct({
  stage: GpuStageName,
  chunkKey: Schema.NonEmptyString,
  manifestJson: Schema.Json,
  inputFiles: Schema.Array(StageInputFile),
  expectedOutputs: Schema.Array(Schema.NonEmptyString),
});

/** @hime5 kiridashi.executor.stage-job-result */
export const StageJobResult = Schema.Struct({
  executedBackend: BackendKind,
  resultJson: Schema.Unknown,
  outputTempPaths: Schema.Record(Schema.NonEmptyString, Schema.NonEmptyString),
});

/** @hime5 kiridashi.executor.progress-listener */
export type ProgressListener = (percent: number, detail: string) => Effect.Effect<void>;

export type StageJob = typeof StageJobRequest.Type;

/** @hime5 kiridashi.executor.stage-execution */
export type StageExecution = Readonly<{
  execute: (
    request: StageJob,
    onProgress: ProgressListener,
  ) => Effect.Effect<typeof StageJobResult.Type, StageExecutionError>;
}>;

export class StageExecutor extends Context.Service<StageExecutor, StageExecution>()(
  "@kiridashi/executor/stage-executor/StageExecutor",
) {}

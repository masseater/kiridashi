import { BackendKind, GpuStageName } from "@kiridashi/studio-schema";
import { Schema } from "effect";

/** @hime5 kiridashi.executor.stage-tagged-error */
const taggedError = Schema.TaggedError;

/** @hime5 kiridashi.executor.failure */
export const FAILURE = {
  cudaOom: "CUDA_OOM",
  uploadLimit: "REMOTE_UPLOAD_LIMIT_EXCEEDED",
  colabUnavailable: "COLAB_QUOTA_OR_UNAVAILABLE",
  colabDisconnected: "COLAB_DISCONNECTED",
  workerExit: "WORKER_NONZERO_EXIT",
  schemaMismatch: "SCHEMA_MISMATCH",
} as const;

export const StageFailureReason = Schema.Literals([
  FAILURE.cudaOom,
  FAILURE.uploadLimit,
  FAILURE.colabUnavailable,
  FAILURE.colabDisconnected,
  FAILURE.workerExit,
  FAILURE.schemaMismatch,
]);

export class StageExecutionError extends taggedError<
  StageExecutionError,
  { readonly brand: unique symbol }
>()("StageExecutionError", {
  stage: GpuStageName,
  backend: BackendKind,
  reason: StageFailureReason,
  message: Schema.String,
  retryable: Schema.Boolean,
}) {}

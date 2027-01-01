import { Schema } from "effect";

/** @hime5 kiridashi.executor.worker-tagged-error */
const taggedError = Schema.TaggedError;

export class WorkerError extends taggedError<WorkerError, { readonly brand: unique symbol }>()(
  "WorkerError",
  {
    message: Schema.String,
    isOutOfMemory: Schema.Boolean,
  },
) {}

export const workerFailed = (message: string): WorkerError =>
  WorkerError.make({ message, isOutOfMemory: false });

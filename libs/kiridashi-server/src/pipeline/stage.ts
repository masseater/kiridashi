import type { StageExecutor } from "@kiridashi/executor";
import type { ClaudeSession } from "@kiridashi/resolver";
import type { ExecutedBackend, VideoRecord, VideoStageStatus } from "@kiridashi/studio-schema";
import type { Effect } from "effect";

import type { Chunk, Stage } from "#/db/index.ts";
import type { LedgerError } from "#/ledger-error.ts";

import type { ProgressListener } from "./local-worker.ts";
import type { ResolverFailure } from "./resolver-types.ts";
import type { LedgerServices, StorageServices, WorkerServices } from "./services.ts";

export type Video = typeof VideoRecord.Type;

/**
 * @hime5 kiridashi.pipeline.pipeline-services
 * @stability unstable
 */
export type PipelineServices =
  | ClaudeSession
  | LedgerServices
  | StageExecutor
  | StorageServices
  | WorkerServices;

/** @hime5 kiridashi-server.pipeline.stage.stage-failure */
type StageFailure = Effect.Error<ReturnType<StageExecutor["Service"]["execute"]>>;

/** @hime5 kiridashi.pipeline.pipeline-error */
export type PipelineError = LedgerError | ResolverFailure | StageFailure;

/**
 * @hime5 kiridashi.pipeline.stage-outcome
 * @stability unstable
 */
export type StageOutcome = Readonly<{
  backend: typeof ExecutedBackend.Type;
  commit: Effect.Effect<void, LedgerError, LedgerServices>;
}>;

/**
 * @hime5 kiridashi.pipeline.stage-work
 * @stability unstable
 */
export type StageWork = Readonly<{
  stage: Stage;
  status: typeof VideoStageStatus.Type;
  prepare: (video: Video) => Effect.Effect<void, PipelineError, PipelineServices>;
  run: (
    video: Video,
    chunk: Chunk,
    onProgress: ProgressListener,
  ) => Effect.Effect<StageOutcome, PipelineError, PipelineServices>;
}>;

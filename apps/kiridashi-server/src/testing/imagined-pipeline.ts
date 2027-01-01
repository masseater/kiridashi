import { StageRouter } from "@kiridashi/executor";
import { Layer, pipe } from "effect";

import { RoutingSettingsLive } from "#/colab/index.ts";
import { OrchestratorLive, ReslicerLive } from "#/pipeline/index.ts";
import { StagingAreaLive } from "#/storage/index.ts";

import { ImaginedClaude } from "./imagined-claude.ts";
import { ImaginedExecutors } from "./imagined-executor.ts";
import { ImaginedTools, ImaginedWorker } from "./imagined-worker.ts";

/**
 * @hime5 kiridashi.testing.imagined-pipeline
 * @stability unstable
 */
export const ImaginedPipeline = pipe(
  Layer.mergeAll(OrchestratorLive, ReslicerLive),
  Layer.provideMerge(StageRouter),
  Layer.provideMerge(Layer.mergeAll(ImaginedExecutors, RoutingSettingsLive)),
  Layer.provideMerge(
    Layer.mergeAll(StagingAreaLive, ImaginedClaude, ImaginedWorker, ImaginedTools),
  ),
);

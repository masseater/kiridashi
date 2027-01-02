import { AgentSdkSession } from "@kiridashi/resolver";
import { Layer, pipe } from "effect";

import {
  LocalWorkerLive,
  MediaToolsLive,
  OrchestratorLive,
  ReslicerLive,
  StudioEventsLive,
} from "#/pipeline/index.ts";

import { CryptoLive, StageServices } from "./stage-services.ts";

/**
 * @hime5 kiridashi.server.studio-services
 * @stability unstable
 */
export const StudioServices = pipe(
  Layer.mergeAll(OrchestratorLive, ReslicerLive),
  Layer.provideMerge(StageServices),
  Layer.provideMerge(Layer.mergeAll(LocalWorkerLive, MediaToolsLive, AgentSdkSession)),
  Layer.provideMerge(Layer.mergeAll(StudioEventsLive, CryptoLive)),
);

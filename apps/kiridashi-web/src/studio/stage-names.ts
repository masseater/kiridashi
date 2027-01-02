import type { GpuStageName, StageName } from "@kiridashi/studio-schema";
import type { verbatim } from "@r_masseater/plover";

import { messages } from "#/messages.ts";

/**
 * @stability experimental
 */
export type Text = ReturnType<typeof verbatim>;

/** @hime5 kiridashi-web.studio.gpu-stages */
const GPU_STAGES = {
  separate: "stageSeparate",
  transcribe: "stageTranscribe",
  embed: "stageEmbed",
  vlm: "visualStage",
} as const;

/** @hime5 kiridashi-web.studio.stages */
const STAGES = {
  PROBE: "stageProbe",
  SEPARATE: "stageSeparate",
  TRANSCRIBE: "stageTranscribe",
  EMBED: "stageEmbed",
  VLM: "stageVlm",
  RESOLVE_CAST: "stageResolveCast",
  RESOLVE_SCENE: "stageResolveScene",
  SLICE: "stageSlice",
} as const;

/** @hime5 kiridashi-web.studio.units */
const UNITS = {
  PROBE: "chunksDone",
  SEPARATE: "chunksDone",
  TRANSCRIBE: "chunksDone",
  EMBED: "chunksDone",
  VLM: "scenesDone",
  RESOLVE_CAST: "linesDone",
  RESOLVE_SCENE: "scenesDone",
  SLICE: "chunksDone",
} as const;

/** @stability experimental */
export const stageName = (stage: typeof GpuStageName.Type): Text =>
  messages.text(GPU_STAGES[stage]);

/** @stability experimental */
export const pipelineStageName = (stage: typeof StageName.Type): Text =>
  messages.text(STAGES[stage]);

/** @stability experimental */
export const chunksDone = (stage: typeof StageName.Type, done: number, total: number): Text =>
  messages.text(UNITS[stage], { done, total });

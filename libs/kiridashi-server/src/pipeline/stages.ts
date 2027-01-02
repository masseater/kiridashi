import { embedStage } from "./embed.ts";
import { probeStage } from "./probe.ts";
import { resolveCastStage, resolveSceneStage } from "./resolve.ts";
import { separateStage } from "./separate.ts";
import { sliceStage } from "./slice.ts";
import type { StageWork } from "./stage.ts";
import { transcribeStage } from "./transcribe.ts";
import { vlmStage } from "./vlm.ts";

/**
 * @hime5 kiridashi.pipeline.stages
 * @stability unstable
 */
export const STAGES: readonly StageWork[] = [
  probeStage,
  separateStage,
  transcribeStage,
  embedStage,
  vlmStage,
  resolveCastStage,
  resolveSceneStage,
  sliceStage,
];

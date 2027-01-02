import { inputReference } from "@kiridashi/executor";
import { VIDEO_STATUS, STAGE, VlmManifest, VlmResult } from "@kiridashi/studio-schema";
import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { changeUtterance, readUtterances } from "#/db/index.ts";

import { payloadOf } from "./payload.ts";
import { proxyOf } from "./proxy-of.ts";
import { referenceAvatars } from "./reference-avatars.ts";
import { askStage, backendOf, inHalves } from "./stage-job.ts";
import type { StageOutcome, StageWork } from "./stage.ts";
import { VlmPayload, planObservation } from "./vlm-plan.ts";

type Observed = (typeof VlmResult.Type)["observations"][number];

const keepObservations = Effect.fn(function* keepObservations(observed: readonly Observed[]) {
  yield* Effect.forEach(
    observed,
    ({ utteranceId, observation }) =>
      changeUtterance(utteranceId, { vlmObservationJson: observation }),
    { concurrency: 1, discard: true },
  );
});

const sceneJob = Effect.fn(function* sceneJob(
  videoId: typeof VideoId.Type,
  { sceneId, proxyIndex }: typeof VlmPayload.Type,
) {
  const { proxy, sceneOffsetStartMs } = yield* proxyOf(videoId, proxyIndex);
  const { tile, legend } = yield* referenceAvatars(videoId);
  const given = {
    sceneId,
    proxyMp4Path: inputReference(proxy.logicalName),
    sceneOffsetStartMs,
    modelTier: "qwen3-vl-4b-uqff4",
    referenceAvatarsTileWebpPath: pipe(
      tile,
      Option.map(({ logicalName }) => inputReference(logicalName)),
      Option.getOrNull,
    ),
    referenceAvatarLegend: legend,
  } as const;
  return { given, inputs: [proxy, ...Option.toArray(tile)] };
});

/**
 * @hime5 kiridashi.pipeline.vlm-stage
 * @stability unstable
 */
export const vlmStage: StageWork = {
  stage: STAGE.vlm,
  status: VIDEO_STATUS.vlmObserving,
  prepare: planObservation,
  run: Effect.fn(function* run({ videoId }, { chunkKey, ...chunk }, onProgress) {
    const payload = yield* payloadOf(VlmPayload, { chunkKey, ...chunk });
    const lines = yield* readUtterances(payload.utteranceIds);
    const { given, inputs } = yield* sceneJob(videoId, payload);
    const spans = pipe(
      lines,
      Arr.map(({ utteranceId, startMs, endMs }) => ({ utteranceId, startMs, endMs })),
    );
    const job = { stage: "vlm", chunkKey, schema: VlmManifest, inputs } as const;
    const answers = yield* inHalves(spans, (items) =>
      askStage({ ...job, manifest: { ...given, items } }, VlmResult, onProgress),
    );
    const observed = pipe(
      answers,
      Arr.flatMap(({ result }) => result.observations),
    );
    return {
      backend: backendOf(answers),
      commit: keepObservations(observed),
    } satisfies StageOutcome;
  }, Effect.scoped),
};

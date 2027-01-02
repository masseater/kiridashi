import { resolveCast, resolveScene } from "@kiridashi/resolver";
import { VIDEO_STATUS, STAGE, SceneId } from "@kiridashi/studio-schema";
import { Effect, Schema } from "effect";

import { atomically, insertChunk, listScenes } from "#/db/index.ts";

import { payloadOf } from "./payload.ts";
import { resolved } from "./resolution.ts";
import type { StageWork } from "./stage.ts";

/** @hime5 kiridashi.pipeline.resolve-payload */
const ResolvePayload = Schema.Struct({ sceneId: SceneId });

/**
 * @hime5 kiridashi.pipeline.resolve-cast-stage
 * @stability unstable
 */
export const resolveCastStage: StageWork = {
  stage: STAGE.resolveCast,
  status: VIDEO_STATUS.resolvingCast,
  prepare: ({ videoId }) => insertChunk(videoId, "RESOLVE_CAST", { chunkKey: "cast", payload: {} }),
  run: (video) => resolved(video, resolveCast(video.videoId)),
};

/**
 * @hime5 kiridashi.pipeline.resolve-scene-stage
 * @stability unstable
 */
export const resolveSceneStage: StageWork = {
  stage: STAGE.resolveScene,
  status: VIDEO_STATUS.resolvingScenes,
  prepare: Effect.fn(function* prepare({ videoId }) {
    const scenes = yield* listScenes(videoId);
    yield* Effect.forEach(
      scenes,
      ({ sceneId, sceneIndex }) =>
        insertChunk(videoId, "RESOLVE_SCENE", {
          chunkKey: String(sceneIndex),
          payload: { sceneId },
        }),
      { concurrency: 1, discard: true },
    );
  }, atomically),
  run: Effect.fn(function* run(video, chunk) {
    const { sceneId } = yield* payloadOf(ResolvePayload, chunk);
    return yield* resolved(video, resolveScene(video.videoId, sceneId));
  }),
};

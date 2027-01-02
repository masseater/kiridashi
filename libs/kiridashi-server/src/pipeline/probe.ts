import {
  VIDEO_STATUS,
  STAGE,
  BACKEND,
  ProbeResult,
  SCENE_DURATION_MS,
  SceneId,
} from "@kiridashi/studio-schema";
import type { SceneChunkRecord } from "@kiridashi/studio-schema";
import { Effect } from "effect";

import { insertScene } from "#/db/index.ts";
import { Blob, commitBlob, newStagedPath } from "#/storage/index.ts";
import { newUlid } from "#/ulid.ts";

import { runLocally } from "./local-worker.ts";
import { discardStaged } from "./stage-job.ts";
import type { StageOutcome, StageWork, Video } from "./stage.ts";

type ProbedScene = (typeof ProbeResult.Type)["scenes"][number];

const keepScene = Effect.fn(function* keepScene(
  { videoId }: Video,
  { sceneIndex, startMs, endMs, proxyMp4Path }: ProbedScene,
) {
  const ulid = yield* newUlid;
  yield* commitBlob(proxyMp4Path, Blob.SceneProxy({ videoId, index: sceneIndex }));
  return {
    sceneId: SceneId.make(`scn_${ulid}`),
    videoId,
    sceneIndex,
    startMs,
    endMs,
    proxyReady: true,
  } satisfies typeof SceneChunkRecord.Type;
});

/**
 * @hime5 kiridashi.pipeline.probe-stage
 * @stability unstable
 */
export const probeStage: StageWork = {
  stage: STAGE.probe,
  status: VIDEO_STATUS.probing,
  prepare: () => Effect.void,
  run: (video, _chunk, onProgress) =>
    Effect.acquireUseRelease(
      newStagedPath,
      (workDir) =>
        Effect.gen(function* run() {
          const { videoId, sourcePath } = video;
          const { audioFlacPath, scenes } = yield* runLocally(
            {
              subcommand: "probe",
              manifest: { videoId, sourcePath, workDir, targetSceneDurationMs: SCENE_DURATION_MS },
            },
            ProbeResult,
            onProgress,
          );
          yield* commitBlob(audioFlacPath, Blob.Audio({ videoId }));
          const kept = yield* Effect.forEach(scenes, (scene) => keepScene(video, scene), {
            concurrency: 1,
          });
          return {
            backend: BACKEND.local,
            commit: Effect.forEach(kept, insertScene, { concurrency: 1, discard: true }),
          } satisfies StageOutcome;
        }),
      discardStaged,
    ),
};

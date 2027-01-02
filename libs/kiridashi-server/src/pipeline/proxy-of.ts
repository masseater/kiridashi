import { ONE, SCENE_DURATION_MS, TWO } from "@kiridashi/studio-schema";
import type { VideoId } from "@kiridashi/studio-schema";
import { Effect } from "effect";

import { Blob, pathOfBlob } from "#/storage/index.ts";

import { inputFile } from "./stage-job.ts";

export const proxyIndexOf = (
  { startMs, endMs }: Readonly<{ startMs: number; endMs: number }>,
  durationMs: number,
): number => {
  const middle = Math.min((startMs + endMs) / TWO, durationMs - ONE);
  return Math.floor(middle / SCENE_DURATION_MS);
};

/** @stability unstable */
export const proxyOf = Effect.fn(function* proxyOf(videoId: typeof VideoId.Type, index: number) {
  const path = yield* pathOfBlob(Blob.SceneProxy({ videoId, index }));
  const proxy = yield* inputFile(`scene_${String(index)}.proxy.mp4`, path);
  return { proxy, sceneOffsetStartMs: index * SCENE_DURATION_MS };
});

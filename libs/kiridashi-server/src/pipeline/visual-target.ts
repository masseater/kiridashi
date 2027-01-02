import { resolverFailed } from "@kiridashi/resolver";
import type { UtteranceId } from "@kiridashi/studio-schema";
import { Effect, Option } from "effect";

import { findVideo, readUtterances } from "#/db/index.ts";

import { proxyIndexOf, proxyOf } from "./proxy-of.ts";

/** @stability unstable */
export const readVisualTarget = Effect.fn(function* readVisualTarget(
  utteranceId: typeof UtteranceId.Type,
) {
  const [line] = yield* readUtterances([utteranceId]);
  const found = yield* Effect.fromOption(Option.fromNullishOr(line), () =>
    resolverFailed(`発話が見つからない: ${utteranceId}`),
  );
  const { videoId, startMs, endMs } = found;
  const { durationMs } = yield* findVideo(videoId);
  const proxyIndex = proxyIndexOf(found, durationMs);
  const { proxy, sceneOffsetStartMs } = yield* proxyOf(videoId, proxyIndex);
  return { proxy, sceneOffsetStartMs, modelTier: "qwen3-vl-4b-uqff4" as const, startMs, endMs };
});

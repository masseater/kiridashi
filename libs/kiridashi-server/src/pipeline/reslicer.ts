import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Context, Effect, FiberSet, Layer, pipe } from "effect";

import { atomically, findVideo, listUtterances } from "#/db/index.ts";

import { markSliced, sliceLines } from "./slice-lines.ts";
import type { Video } from "./stage.ts";
import { StudioEvents } from "./studio-events.ts";

/** @hime5 kiridashi.pipeline.sliced-statuses */
const SLICED_STATUSES: readonly Video["stageStatus"][] = ["SLICING", "READY"];

export class Reslicer extends Context.Service<
  Reslicer,
  {
    readonly resliceStale: (videoId: typeof VideoId.Type) => Effect.Effect<void>;
    readonly awaitIdle: Effect.Effect<void>;
  }
>()("@kiridashi/server/pipeline/reslicer") {}

const reslice = Effect.fn(function* reslice(videoId: typeof VideoId.Type) {
  const { publish } = yield* StudioEvents;
  const video = yield* findVideo(videoId);
  const lines = yield* listUtterances(videoId);
  const stale = pipe(
    lines,
    Arr.filter(({ vocalReady }) => !vocalReady),
    Arr.map(({ utteranceId }) => utteranceId),
  );
  const isSliced = pipe(SLICED_STATUSES, Arr.contains(video.stageStatus));
  if (!isSliced || Arr.isReadonlyArrayEmpty(stale)) {
    return;
  }
  const sliced = yield* sliceLines(video, stale);
  yield* pipe(markSliced(sliced), atomically);
  yield* publish({ _tag: "LedgerMutated", videoId, mutatedScope: "utterances" });
});

/**
 * @hime5 kiridashi.pipeline.reslicer-layer
 * @stability unstable
 */
export const ReslicerLive = Layer.effect(
  Reslicer,
  Effect.gen(function* ReslicerLive() {
    const jobs = yield* FiberSet.make();
    const context = yield* Effect.context<Effect.Services<ReturnType<typeof reslice>>>();
    return {
      resliceStale: (videoId: typeof VideoId.Type): Effect.Effect<void> =>
        pipe(
          reslice(videoId),
          Effect.tapError(({ message }) => Effect.logError(message)),
          Effect.ignore,
          Effect.provide(context),
          FiberSet.run(jobs),
          Effect.asVoid,
        ),
      awaitIdle: FiberSet.awaitEmpty(jobs),
    };
  }),
);

import { STAGE } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import {
  atomically,
  markDone,
  markFailed,
  markRunning,
  nextChunk,
  setVideoStatus,
  stageCounts,
} from "#/db/index.ts";
import type { Chunk, Stage } from "#/db/index.ts";

import { announce } from "./announce.ts";
import type { PipelineError, PipelineServices, StageWork, Video } from "./stage.ts";
import { StudioEvents } from "./studio-events.ts";

const mutatedBy = (stage: Stage): "both" | "utterances" => {
  if (stage === STAGE.resolveCast || stage === STAGE.resolveScene) {
    return "both";
  }
  return "utterances";
};

const runChunk = Effect.fn(function* runChunk(video: Video, work: StageWork, chunk: Chunk) {
  const { videoId } = video;
  const { publish } = yield* StudioEvents;
  const context = yield* Effect.context<Effect.Services<ReturnType<typeof announce>>>();
  const moment = { status: work.status, stage: Option.some(work.stage) };
  const onProgress = (_percent: number, detail: string): Effect.Effect<void> =>
    pipe(announce(videoId, { ...moment, detail }), Effect.ignore, Effect.provide(context));
  yield* markRunning(chunk.chunkId);
  const { backend, commit } = yield* pipe(
    work.run(video, chunk, onProgress),
    Effect.tapError(({ message }) => markFailed(chunk.chunkId, message)),
  );
  yield* pipe(commit, Effect.andThen(markDone(chunk.chunkId, backend)), atomically);
  yield* announce(videoId, { ...moment, detail: "" });
  yield* publish({ _tag: "LedgerMutated", videoId, mutatedScope: mutatedBy(work.stage) });
});

const runRemaining = (
  video: Video,
  work: StageWork,
): Effect.Effect<void, PipelineError, PipelineServices | StudioEvents> =>
  Effect.gen(function* runRemaining_() {
    const chunk = yield* nextChunk(video.videoId, work.stage);
    yield* pipe(
      chunk,
      Option.match({
        onNone: () => Effect.void,
        onSome: (found) =>
          pipe(runChunk(video, work, found), Effect.andThen(runRemaining(video, work))),
      }),
    );
  });

/** @stability unstable */
export const runStage = Effect.fn(function* runStage(video: Video, work: StageWork) {
  const { videoId } = video;
  yield* setVideoStatus(videoId, work.status);
  const counts = yield* stageCounts(videoId);
  const isPrepared = pipe(
    counts,
    Arr.some(({ stage }) => stage === work.stage),
  );
  yield* Effect.when(work.prepare(video), Effect.succeed(!isPrepared));
  yield* announce(videoId, { status: work.status, stage: Option.some(work.stage), detail: "" });
  yield* runRemaining(video, work);
});

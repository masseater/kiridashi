import { ColabExecutor, authStatus } from "@kiridashi/executor";
import { Array as Arr, Effect, Schedule, pipe } from "effect";

import { listVideos, rewindRunning } from "#/db/index.ts";
import { clearStaging } from "#/storage/index.ts";

import { Orchestrator } from "./orchestrator.ts";
import { Reslicer } from "./reslicer.ts";
import type { Video } from "./stage.ts";

/** @hime5 kiridashi.pipeline.orphan-sweep-interval */
const ORPHAN_SWEEP_INTERVAL = "15 minutes";

/** @hime5 kiridashi.pipeline.resting-statuses */
const RESTING_STATUSES: readonly Video["stageStatus"][] = ["READY", "PAUSED", "FAILED"];

/**
 * @hime5 kiridashi.pipeline.recover
 * @stability unstable
 */
export const recover = Effect.gen(function* recover() {
  const orchestrator = yield* Orchestrator;
  const reslicer = yield* Reslicer;
  yield* clearStaging;
  yield* rewindRunning;
  const videos = yield* listVideos;
  const unfinished = pipe(
    videos,
    Arr.filter(({ stageStatus }) => !pipe(RESTING_STATUSES, Arr.contains(stageStatus))),
  );
  const ready = pipe(
    videos,
    Arr.filter(({ stageStatus }) => stageStatus === "READY"),
  );
  yield* Effect.forEach(unfinished, ({ videoId }) => orchestrator.start(videoId), {
    concurrency: 1,
    discard: true,
  });
  yield* Effect.forEach(ready, ({ videoId }) => reslicer.resliceStale(videoId), {
    concurrency: 1,
    discard: true,
  });
});

/**
 * @hime5 kiridashi.pipeline.sweep-orphans-forever
 * @stability unstable
 */
export const sweepOrphansForever = Effect.gen(function* sweepOrphansForever() {
  const { sweepOrphans } = yield* ColabExecutor;
  const sweepIfConnected = Effect.gen(function* sweepIfConnected_() {
    const status = yield* authStatus;
    yield* Effect.when(sweepOrphans, Effect.succeed(status === "CONNECTED"));
  });
  yield* pipe(
    sweepIfConnected,
    Effect.catch(({ message }) => Effect.logWarning(message)),
    Effect.repeat(Schedule.spaced(ORPHAN_SWEEP_INTERVAL)),
  );
});

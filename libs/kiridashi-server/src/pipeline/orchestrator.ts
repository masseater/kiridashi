import type { VideoId } from "@kiridashi/studio-schema";
import { VIDEO_STATUS, ONE } from "@kiridashi/studio-schema";
import { Context, Effect, FiberMap, Layer, Option, Semaphore, pipe } from "effect";

import { atomically, rewindRunningOf, setVideoStatus } from "#/db/index.ts";
import type { LedgerError } from "#/ledger-error.ts";

import { announce } from "./announce.ts";
import { runVideo, showNextStage } from "./run-video.ts";

type Id = typeof VideoId.Type;

export class Orchestrator extends Context.Service<
  Orchestrator,
  {
    readonly start: (videoId: Id) => Effect.Effect<void, LedgerError>;
    readonly pause: (videoId: Id) => Effect.Effect<void, LedgerError>;
    readonly awaitIdle: Effect.Effect<void, LedgerError>;
  }
>()("@kiridashi/server/pipeline/orchestrator") {}

const markPaused = Effect.fn(function* markPaused(videoId: Id) {
  yield* pipe(
    rewindRunningOf(videoId),
    Effect.andThen(setVideoStatus(videoId, "PAUSED")),
    atomically,
  );
  yield* announce(videoId, { status: VIDEO_STATUS.paused, stage: Option.none(), detail: "" });
});

/**
 * @hime5 kiridashi.pipeline.orchestrator-layer
 * @stability unstable
 */
export const OrchestratorLive = Layer.effect(
  Orchestrator,
  Effect.gen(function* OrchestratorLive() {
    const jobs = yield* FiberMap.make<Id, unknown, LedgerError>();
    const turns = yield* Semaphore.make(ONE);
    const context = yield* Effect.context<Effect.Services<ReturnType<typeof runVideo>>>();

    const start = Effect.fn(function* start(videoId: Id) {
      const isRunning = yield* FiberMap.has(jobs, videoId);
      if (isRunning) {
        return;
      }
      yield* showNextStage(videoId);
      yield* pipe(
        runVideo(videoId),
        turns.withPermits(ONE),
        FiberMap.run(jobs, videoId, { onlyIfMissing: true }),
      );
    });

    const pause = Effect.fn(function* pause(videoId: Id) {
      const isRunning = yield* FiberMap.has(jobs, videoId);
      if (isRunning) {
        yield* FiberMap.remove(jobs, videoId);
        yield* markPaused(videoId);
      }
    });

    return {
      start: (videoId: Id): Effect.Effect<void, LedgerError> =>
        pipe(start(videoId), Effect.provide(context)),
      pause: (videoId: Id): Effect.Effect<void, LedgerError> =>
        pipe(pause(videoId), Effect.provide(context)),
      awaitIdle: FiberMap.awaitEmpty(jobs),
    };
  }),
);

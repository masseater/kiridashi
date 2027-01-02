import { ColabExecutor } from "@kiridashi/executor";
import { VIDEO_STATUS } from "@kiridashi/studio-schema";
import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Cause, Effect, Option, pipe } from "effect";

import { findVideo, setVideoStatus, stageCounts } from "#/db/index.ts";

import { announce } from "./announce.ts";
import { CurrentVideo } from "./current-video.ts";
import { runStage } from "./run-stage.ts";
import { STAGES } from "./stages.ts";

type Id = typeof VideoId.Type;

const finish = Effect.fn(function* finish(videoId: Id) {
  yield* setVideoStatus(videoId, "READY");
  yield* announce(videoId, { status: VIDEO_STATUS.ready, stage: Option.some("SLICE"), detail: "" });
});

const messageOf = (cause: Cause.Cause<Readonly<{ message: string }>>): string =>
  pipe(
    Cause.findErrorOption(cause),
    Option.match({ onNone: () => Cause.pretty(cause), onSome: ({ message }) => message }),
  );

const fail = Effect.fn(function* fail(videoId: Id, message: string) {
  yield* Effect.logError(message);
  yield* setVideoStatus(videoId, "FAILED", Option.some(message));
  yield* announce(videoId, { status: VIDEO_STATUS.failed, stage: Option.none(), detail: message });
});

/** @stability unstable */
export const showNextStage = Effect.fn(function* showNextStage(videoId: Id) {
  const counts = yield* stageCounts(videoId);
  const isFinished = ({ stage }: (typeof STAGES)[number]): boolean =>
    pipe(
      counts,
      Arr.some((count) => count.stage === stage && count.completedChunks === count.totalChunks),
    );
  const next = pipe(
    STAGES,
    Arr.findFirst((work) => !isFinished(work)),
    Option.map(({ status }) => status),
    Option.getOrElse(() => "SLICING" as const),
  );
  yield* setVideoStatus(videoId, next);
  yield* announce(videoId, { status: next, stage: Option.none(), detail: "" });
});

const runStages = Effect.fn(function* runStages(videoId: Id) {
  const video = yield* findVideo(videoId);
  yield* Effect.forEach(STAGES, (work) => runStage(video, work), {
    concurrency: 1,
    discard: true,
  });
  yield* finish(videoId);
});

/** @stability unstable */
export const runVideo = Effect.fn(function* runVideo(videoId: Id) {
  const { withSession } = yield* ColabExecutor;
  yield* pipe(
    withSession(runStages(videoId)),
    Effect.provideService(CurrentVideo, Option.some(videoId)),
    Effect.catchCause((cause) => {
      if (Cause.hasInterruptsOnly(cause)) {
        return Effect.interrupt;
      }
      return fail(videoId, messageOf(cause));
    }),
  );
});

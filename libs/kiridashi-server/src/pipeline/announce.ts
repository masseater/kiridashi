import type { VideoId, VideoStageStatus } from "@kiridashi/studio-schema";
import { ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { stageCounts } from "#/db/index.ts";
import type { Stage } from "#/db/index.ts";

import { StudioEvents } from "./studio-events.ts";

/** @hime5 kiridashi.pipeline.stage-moment */
type StageMoment = Readonly<{
  status: typeof VideoStageStatus.Type;
  stage: Option.Option<Stage>;
  detail: string;
}>;

/** @stability unstable */
export const announce = Effect.fn(function* announce(
  videoId: typeof VideoId.Type,
  { status, stage, detail }: StageMoment,
) {
  const { publish } = yield* StudioEvents;
  const counts = yield* stageCounts(videoId);
  const { completedChunks, totalChunks, activeBackend } = pipe(
    counts,
    Arr.findFirst((count) => pipe(stage, Option.contains(count.stage))),
    Option.getOrElse(() => ({
      completedChunks: ZERO,
      totalChunks: ZERO,
      activeBackend: Option.getOrNull(Option.none()),
    })),
  );
  yield* publish({
    _tag: "JobStageChanged",
    videoId,
    stageStatus: status,
    completedChunks,
    totalChunks,
    activeBackend,
    detail,
  });
});

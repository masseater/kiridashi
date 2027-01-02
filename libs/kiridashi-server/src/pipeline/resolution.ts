import { ResolverLedger } from "@kiridashi/resolver";
import { BACKEND } from "@kiridashi/studio-schema";
import { Effect, Ref, pipe } from "effect";

import { keepAvatar } from "./keep-avatar.ts";
import { keepResolution } from "./keep-resolution.ts";
import type { PipelineError, PipelineServices, StageOutcome, Video } from "./stage.ts";
import { NOTHING_STAGED } from "./staged-changes.ts";
import { stagedLedger } from "./staged-ledger.ts";

/** @stability unstable */
export const resolved = Effect.fn(function* resolved<Err extends PipelineError>(
  video: Video,
  resolution: Effect.Effect<void, Err, PipelineServices | ResolverLedger>,
) {
  const staged = yield* Ref.make(NOTHING_STAGED);
  const ledger = yield* stagedLedger(staged, video.videoId);
  yield* pipe(resolution, Effect.provideService(ResolverLedger, ledger));
  const changes = yield* Ref.get(staged);
  const characters = yield* Effect.forEach(
    changes.characters,
    (character) => keepAvatar(video, character),
    { concurrency: 1 },
  );
  return {
    backend: BACKEND.claude,
    commit: keepResolution(characters, changes),
  } satisfies StageOutcome;
});

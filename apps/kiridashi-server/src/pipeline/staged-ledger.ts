import { ResolverLedger, resolverFailed } from "@kiridashi/resolver";
import type { VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Ref, pipe } from "effect";

import { readVoices } from "./read-voices.ts";
import type { ResolveScope, ResolverFailure, UtterancePatch } from "./resolver-types.ts";
import type { LedgerServices, StorageServices } from "./services.ts";
import { withPatch } from "./staged-changes.ts";
import { saveCharacter } from "./staged-character.ts";
import { readText, readVideo } from "./staged-view.ts";
import type { Staged } from "./staged-view.ts";
import { readVisualTarget } from "./visual-target.ts";

/** @stability unstable */
export const stagedLedger = Effect.fn(function* stagedLedger(
  staged: Staged,
  videoId: typeof VideoId.Type,
) {
  const context = yield* Effect.context<LedgerServices | StorageServices>();
  const text = yield* pipe(readText(videoId), Effect.provide(context), Effect.cached);
  const view = { staged, text };
  const answering = <Value>(
    effect: Effect.Effect<Value, Readonly<{ message: string }>, LedgerServices | StorageServices>,
  ): Effect.Effect<Value, ResolverFailure> =>
    pipe(
      effect,
      Effect.mapError(({ message }) => resolverFailed(message)),
      Effect.provide(context),
    );
  return ResolverLedger.of({
    readVideo: () => answering(readVideo(view)),
    readVoices: () => answering(readVoices(videoId)),
    readVisualTarget: (utteranceId) => answering(readVisualTarget(utteranceId)),
    saveCharacter: (scope, draft) => answering(saveCharacter(view, scope, draft)),
    applyPatches: (_scope: ResolveScope, patches: readonly UtterancePatch[]) =>
      pipe(
        Effect.forEach(
          patches,
          (patch) => Ref.update(staged, (changes) => withPatch(changes, patch)),
          { concurrency: 1, discard: true },
        ),
        Effect.as(Arr.length(patches)),
      ),
  });
});

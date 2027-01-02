import type { VideoId } from "@kiridashi/studio-schema";
import { Effect, Ref } from "effect";

import { listCharacters, listUtterances } from "#/db/index.ts";
import type { LedgerError } from "#/ledger-error.ts";

import type { VideoText } from "./resolver-types.ts";
import { withStaged } from "./staged-changes.ts";
import type { StagedChanges } from "./staged-changes.ts";

/** @hime5 kiridashi.pipeline.staged */
export type Staged = Ref.Ref<StagedChanges>;

/** @hime5 kiridashi.pipeline.staged-view */
export type StagedView = Readonly<{ staged: Staged; text: Effect.Effect<VideoText, LedgerError> }>;

/** @stability unstable */
export const readText = Effect.fn(function* readText(videoId: typeof VideoId.Type) {
  const utterances = yield* listUtterances(videoId);
  const characters = yield* listCharacters(videoId);
  return { utterances, characters } satisfies VideoText;
});

export const readVideo = Effect.fn(function* readVideo({ staged, text }: StagedView) {
  const before = yield* text;
  const changes = yield* Ref.get(staged);
  return withStaged(before, changes);
});

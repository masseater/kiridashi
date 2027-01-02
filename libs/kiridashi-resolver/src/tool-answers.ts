import { StageExecutor, inputReference } from "@kiridashi/executor";
import { VlmAskResult } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Schema, pipe } from "effect";

import { ROW_COLUMNS, dialogueRows, dialogueWindow, unassignedIn } from "./dialogue.ts";
import { patchesOf, rejectedReason } from "./patches.ts";
import type { CommitInput } from "./patches.ts";
import { ResolverError } from "./resolver-error.ts";
import { ResolverLedger } from "./resolver-ledger.ts";
import type { ResolveScope } from "./resolver-ledger.ts";
import type {
  AskVlmInput,
  CompareVoicesInput,
  DialogueWindowInput,
  UpsertCharacterInput,
} from "./tool-schemas.ts";
import { compareVoices } from "./voice-metrics.ts";

/** @hime5 kiridashi.resolver.default-radius */
const DEFAULT_RADIUS = 10;

/** @hime5 kiridashi.resolver.remaining-sample */
const REMAINING_SAMPLE = 10;

export const getDialogueWindow = Effect.fn(function* getDialogueWindow(
  scope: ResolveScope,
  input: typeof DialogueWindowInput.Type,
) {
  const ledger = yield* ResolverLedger;
  const { utterances, characters } = yield* ledger.readVideo(scope.videoId);
  const wanted = dialogueWindow(utterances, {
    centerUtteranceId: Option.fromUndefinedOr(input.centerUtteranceId),
    rawClusterId: Option.fromUndefinedOr(input.rawClusterId),
    radius: input.radius ?? DEFAULT_RADIUS,
    onlyUnassigned: input.onlyUnassigned ?? false,
  });
  return { columns: ROW_COLUMNS, rows: dialogueRows(wanted, characters) };
});

export const askLocalVlm = Effect.fn(function* askLocalVlm({
  utteranceId,
  question,
}: typeof AskVlmInput.Type) {
  const ledger = yield* ResolverLedger;
  const executor = yield* StageExecutor;
  const target = yield* ledger.readVisualTarget(utteranceId);
  const { resultJson } = yield* pipe(
    executor.execute(
      {
        stage: "vlm",
        chunkKey: `ask:${utteranceId}`,
        manifestJson: {
          proxyMp4Path: inputReference(target.proxy.logicalName),
          sceneOffsetStartMs: target.sceneOffsetStartMs,
          modelTier: target.modelTier,
          target: { utteranceId, startMs: target.startMs, endMs: target.endMs },
          question,
        },
        inputFiles: [target.proxy],
        expectedOutputs: [],
      },
      () => Effect.void,
    ),
    Effect.mapError(({ message }) => ResolverError.make({ message })),
  );
  return yield* pipe(
    Schema.decodeUnknownEffect(VlmAskResult)(resultJson),
    Effect.mapError(({ message }) => ResolverError.make({ message })),
  );
});

export const compareVoiceMetrics = Effect.fn(function* compareVoiceMetrics(
  scope: ResolveScope,
  { targetIds }: typeof CompareVoicesInput.Type,
) {
  const ledger = yield* ResolverLedger;
  const text = yield* ledger.readVideo(scope.videoId);
  const voices = yield* ledger.readVoices(scope.videoId);
  return compareVoices(targetIds, text, voices);
});

export const upsertCharacter = Effect.fn(function* upsertCharacter(
  scope: ResolveScope,
  input: typeof UpsertCharacterInput.Type,
) {
  const ledger = yield* ResolverLedger;
  const characterId = yield* ledger.saveCharacter(scope, {
    characterId: Option.fromUndefinedOr(input.characterId),
    name: input.name,
    isProvisionalName: input.isProvisionalName,
    isMainCharacter: input.isMainCharacter,
    personaNotes: input.personaNotes,
    avatarSourceUtteranceId: Option.fromUndefinedOr(input.avatarSourceUtteranceId),
  });
  return { characterId };
});

export const commitUtterancePatches = Effect.fn(function* commitUtterancePatches(
  scope: ResolveScope,
  input: CommitInput,
) {
  const ledger = yield* ResolverLedger;
  const text = yield* ledger.readVideo(scope.videoId);
  const patches = patchesOf(scope, text, input);
  const reason = rejectedReason(scope, text, patches);
  if (Option.isSome(reason)) {
    return yield* ResolverError.make({ message: reason.value });
  }
  const appliedCount = yield* ledger.applyPatches(scope, patches);
  const changed = yield* ledger.readVideo(scope.videoId);
  const remaining = unassignedIn(scope, changed);
  return {
    appliedCount,
    remainingUnassignedCount: Arr.length(remaining),
    remainingSampleIds: pipe(
      remaining,
      Arr.take(REMAINING_SAMPLE),
      Arr.map(({ utteranceId }) => utteranceId),
    ),
  };
});

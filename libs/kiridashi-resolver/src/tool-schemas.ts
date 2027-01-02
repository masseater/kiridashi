import {
  CharacterDisplayName,
  CharacterId,
  ONE,
  UnitScore,
  UtteranceId,
} from "@kiridashi/studio-schema";
import { Schema } from "effect";

/** @hime5 kiridashi.resolver.limits */
const LIMITS = { radius: 20, question: 200, targets: 12 } as const;

/** @hime5 kiridashi.resolver.window-radius */
const WindowRadius = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(ONE),
  Schema.isLessThanOrEqualTo(LIMITS.radius),
);

/** @hime5 kiridashi.resolver.dialogue-window-input */
export const DialogueWindowInput = Schema.Struct({
  centerUtteranceId: Schema.optionalKey(UtteranceId),
  rawClusterId: Schema.optionalKey(Schema.NonEmptyString),
  radius: Schema.optionalKey(WindowRadius),
  onlyUnassigned: Schema.optionalKey(Schema.Boolean),
});

/** @hime5 kiridashi.resolver.ask-vlm-input */
export const AskVlmInput = Schema.Struct({
  utteranceId: UtteranceId,
  question: Schema.NonEmptyString.check(Schema.isMaxLength(LIMITS.question)),
});

/** @hime5 kiridashi.resolver.compare-voices-input */
export const CompareVoicesInput = Schema.Struct({
  targetIds: Schema.Array(Schema.NonEmptyString).check(
    Schema.isMinLength(ONE),
    Schema.isMaxLength(LIMITS.targets),
  ),
});

/** @hime5 kiridashi.resolver.upsert-character-input */
export const UpsertCharacterInput = Schema.Struct({
  characterId: Schema.optionalKey(CharacterId),
  name: CharacterDisplayName,
  isProvisionalName: Schema.Boolean,
  isMainCharacter: Schema.Boolean,
  personaNotes: Schema.String,
  avatarSourceUtteranceId: Schema.optionalKey(UtteranceId),
});

/** @hime5 kiridashi.resolver.cluster-assignment-input */
const ClusterAssignmentInput = Schema.Struct({
  rawClusterId: Schema.NonEmptyString,
  characterId: CharacterId,
  confidence: UnitScore,
});

/** @hime5 kiridashi.resolver.utterance-patch-input */
const UtterancePatchInput = Schema.Struct({
  utteranceId: UtteranceId,
  action: Schema.Literals(["ASSIGN", "DISCARD_NOISE"]),
  characterId: Schema.optionalKey(CharacterId),
  confidence: UnitScore,
  correctedTranscript: Schema.optionalKey(Schema.NonEmptyString),
});

/** @hime5 kiridashi.resolver.commit-patches-input */
export const CommitPatchesInput = Schema.Struct({
  clusterAssignments: ClusterAssignmentInput.pipe(Schema.Array, Schema.optionalKey),
  utterancePatches: UtterancePatchInput.pipe(Schema.Array, Schema.optionalKey),
});

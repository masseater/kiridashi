import { Array as Arr, Option, pipe } from "effect";

import { inScope } from "./dialogue.ts";
import type { ResolveScope, UtterancePatch, VideoText } from "./resolver-ledger.ts";
import type { CommitPatchesInput } from "./tool-schemas.ts";

export type CommitInput = typeof CommitPatchesInput.Type;

const clusterPatches = (
  scope: ResolveScope,
  { utterances }: VideoText,
  { clusterAssignments = [] }: CommitInput,
): readonly UtterancePatch[] =>
  pipe(
    clusterAssignments,
    Arr.flatMap(({ rawClusterId, characterId, confidence }) =>
      pipe(
        utterances,
        Arr.filter(
          (utterance) => inScope(scope, utterance) && utterance.rawClusterId === rawClusterId,
        ),
        Arr.map(({ utteranceId }) => ({
          utteranceId,
          characterId: Option.some(characterId),
          isDiscarded: false,
          confidence,
          correctedTranscript: Option.none(),
        })),
      ),
    ),
  );

const linePatches = ({ utterancePatches = [] }: CommitInput): readonly UtterancePatch[] =>
  pipe(
    utterancePatches,
    Arr.map(({ utteranceId, action, characterId, confidence, correctedTranscript }) => ({
      utteranceId,
      characterId: Option.fromUndefinedOr(characterId),
      isDiscarded: action === "DISCARD_NOISE",
      confidence,
      correctedTranscript: Option.fromUndefinedOr(correctedTranscript),
    })),
  );

export const rejectedReason = (
  scope: ResolveScope,
  { utterances, characters }: VideoText,
  patches: readonly UtterancePatch[],
): Option.Option<string> => {
  const allowed = pipe(
    utterances,
    Arr.filter((utterance) => inScope(scope, utterance)),
    Arr.map(({ utteranceId }) => utteranceId),
  );
  const known = pipe(
    characters,
    Arr.map(({ characterId }) => characterId),
  );
  const outside = pipe(
    patches,
    Arr.filter(({ utteranceId }) => !Arr.contains(allowed, utteranceId)),
    Arr.map(({ utteranceId }) => utteranceId),
  );
  const unknown = pipe(
    patches,
    Arr.flatMap(({ characterId }) => Option.toArray(characterId)),
    Arr.filter((characterId) => !Arr.contains(known, characterId)),
    Arr.dedupe,
  );
  if (Arr.isReadonlyArrayNonEmpty(outside)) {
    return Option.some(`この範囲で変更できない発話: ${Arr.join(outside, ", ")}`);
  }
  if (Arr.isReadonlyArrayNonEmpty(unknown)) {
    return Option.some(`登録されていない characterId: ${Arr.join(unknown, ", ")}`);
  }
  return Option.none();
};

export const patchesOf = (
  scope: ResolveScope,
  text: VideoText,
  input: CommitInput,
): readonly UtterancePatch[] => [...clusterPatches(scope, text, input), ...linePatches(input)];

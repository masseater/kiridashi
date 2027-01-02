import type { StageExecutor } from "@kiridashi/executor";
import type {
  CharacterId,
  CharacterRecord,
  SceneId,
  UtteranceId,
  UtteranceRecord,
  VideoId,
  VlmModelTier,
} from "@kiridashi/studio-schema";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { ResolverError } from "./resolver-error.ts";

/** @hime5 kiridashi.resolver.scope */
export type ResolveScope = Readonly<{
  videoId: typeof VideoId.Type;
  sceneId: Option.Option<typeof SceneId.Type>;
}>;

export type Utterance = typeof UtteranceRecord.Type;

export type Character = typeof CharacterRecord.Type;

/** @hime5 kiridashi.resolver.video-text */
export type VideoText = Readonly<{
  utterances: readonly Utterance[];
  characters: readonly Character[];
}>;

/** @hime5 kiridashi.resolver.voices */
export type Voices = Readonly<Record<string, Readonly<Float32Array>>>;

/** @hime5 kiridashi.resolver.visual-target */
export type VisualTarget = Readonly<{
  proxy: Parameters<StageExecutor["Service"]["execute"]>[0]["inputFiles"][number];
  sceneOffsetStartMs: number;
  modelTier: typeof VlmModelTier.Type;
  startMs: number;
  endMs: number;
}>;

/** @hime5 kiridashi.resolver.character-draft */
export type CharacterDraft = Readonly<{
  characterId: Option.Option<typeof CharacterId.Type>;
  name: string;
  isProvisionalName: boolean;
  isMainCharacter: boolean;
  personaNotes: string;
  avatarSourceUtteranceId: Option.Option<typeof UtteranceId.Type>;
}>;

/** @hime5 kiridashi.resolver.utterance-patch */
export type UtterancePatch = Readonly<{
  utteranceId: typeof UtteranceId.Type;
  characterId: Option.Option<typeof CharacterId.Type>;
  isDiscarded: boolean;
  confidence: number;
  correctedTranscript: Option.Option<string>;
}>;

export class ResolverLedger extends Context.Service<
  ResolverLedger,
  {
    readonly readVideo: (videoId: typeof VideoId.Type) => Effect.Effect<VideoText, ResolverError>;
    readonly readVoices: (videoId: typeof VideoId.Type) => Effect.Effect<Voices, ResolverError>;
    readonly readVisualTarget: (
      utteranceId: typeof UtteranceId.Type,
    ) => Effect.Effect<VisualTarget, ResolverError>;
    readonly saveCharacter: (
      scope: ResolveScope,
      draft: CharacterDraft,
    ) => Effect.Effect<typeof CharacterId.Type, ResolverError>;
    readonly applyPatches: (
      scope: ResolveScope,
      patches: readonly UtterancePatch[],
    ) => Effect.Effect<number, ResolverError>;
  }
>()("@kiridashi/resolver/resolver-ledger/ResolverLedger") {}

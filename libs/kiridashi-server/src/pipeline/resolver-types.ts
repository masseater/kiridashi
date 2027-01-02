import type { ResolverLedger } from "@kiridashi/resolver";
import type { Effect } from "effect";

type Ledger = ResolverLedger["Service"];

export type ResolveScope = Parameters<Ledger["saveCharacter"]>[0];

export type CharacterDraft = Parameters<Ledger["saveCharacter"]>[1];

export type UtterancePatch = Parameters<Ledger["applyPatches"]>[1][number];

/** @hime5 kiridashi-server.pipeline.resolver-types.video-text */
export type VideoText = Effect.Success<ReturnType<Ledger["readVideo"]>>;

/** @hime5 kiridashi-server.pipeline.resolver-types.resolver-failure */
export type ResolverFailure = Effect.Error<ReturnType<Ledger["readVideo"]>>;

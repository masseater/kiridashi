import type { EmbedResult } from "@kiridashi/studio-schema";
import { Effect, pipe } from "effect";
import { Base64 } from "effect/encoding";

import { saveVoice, voiceFromBytes } from "#/db/index.ts";
import { LedgerError } from "#/ledger-error.ts";

type Embedded = (typeof EmbedResult.Type)["items"][number];

const keepVoice = Effect.fn(function* keepVoice({
  utteranceId,
  isOverlapped,
  embeddingF32Base64,
}: Embedded) {
  const bytes = yield* pipe(
    Base64.decode(embeddingF32Base64),
    Effect.fromResult,
    Effect.mapError(({ message }) => LedgerError.make({ message })),
  );
  yield* saveVoice(utteranceId, voiceFromBytes(bytes), isOverlapped);
});

/** @stability unstable */
export const keepVoices = Effect.fn(function* keepVoices(items: readonly Embedded[]) {
  yield* Effect.forEach(items, (item) => keepVoice(item), { concurrency: 1, discard: true });
});

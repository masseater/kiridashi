import { Effect, Schema, pipe } from "effect";

import type { Chunk } from "#/db/index.ts";
import { LedgerError } from "#/ledger-error.ts";

export const payloadOf = <Payload extends Schema.ConstraintDecoder<unknown>>(
  schema: Payload,
  { stage, chunkKey, payload }: Chunk,
): Effect.Effect<Payload["Type"], LedgerError> =>
  pipe(
    payload,
    Schema.decodeUnknownEffect(schema),
    Effect.mapError(({ message }) =>
      LedgerError.make({ message: `${stage} ${chunkKey} の内容を読めない: ${message}` }),
    ),
  );

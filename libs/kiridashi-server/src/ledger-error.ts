import { Schema } from "effect";

/** @hime5 kiridashi.server.tagged-error */
const taggedError = Schema.TaggedError;

export class LedgerError extends taggedError<LedgerError, { readonly brand: unique symbol }>()(
  "LedgerError",
  { message: Schema.String },
) {}

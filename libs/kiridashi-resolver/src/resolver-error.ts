import { Schema } from "effect";

/** @hime5 kiridashi.resolver.tagged-error */
const taggedError = Schema.TaggedError;

export class ResolverError extends taggedError<ResolverError, { readonly brand: unique symbol }>()(
  "ResolverError",
  { message: Schema.String },
) {}

export const resolverFailed = (message: string): ResolverError => ResolverError.make({ message });

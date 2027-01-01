import { Schema } from "effect";

const taggedError = Schema.TaggedError;

export class ApiFailed extends taggedError<ApiFailed, { readonly brand: unique symbol }>()(
  "ApiFailed",
  {
    message: Schema.String,
  },
) {}

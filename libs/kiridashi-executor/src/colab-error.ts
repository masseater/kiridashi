import { Schema } from "effect";

/** @hime5 kiridashi.executor.colab-tagged-error */
const taggedError = Schema.TaggedError;

export class ColabError extends taggedError<ColabError, { readonly brand: unique symbol }>()(
  "ColabError",
  {
    message: Schema.String,
    isMissing: Schema.Boolean,
  },
) {
  public static because(message: string): ColabError {
    return ColabError.make({ message, isMissing: false });
  }
}

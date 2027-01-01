import { Schema } from "effect";

/** @hime5 kiridashi-web.studio.tagged-error */
const taggedError = Schema.TaggedError;

/** @stability experimental */
export class StorageRefused extends taggedError<
  StorageRefused,
  { readonly brand: unique symbol }
>()("StorageRefused", { cause: Schema.Defect() }) {}

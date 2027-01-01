import { Schema } from "effect";

/** @hime5 kiridashi-web.player.tagged-error */
const taggedError = Schema.TaggedError;

/** @stability experimental */
export class MediaRefused extends taggedError<MediaRefused, { readonly brand: unique symbol }>()(
  "MediaRefused",
  { cause: Schema.Defect() },
) {}

import { Context } from "effect";

/** @hime5 kiridashi.testing.studio-set-shape */
type Props = Readonly<{
  movie: Uint8Array;
  voiceOf: (span: string) => Uint8Array;
  webRoot: string;
}>;

/** @hime5 kiridashi.testing.movie-bytes */
export const MOVIE_BYTES = "0123456789abcdef";

const bytesOf = (text: string): Uint8Array => new TextEncoder().encode(text);

/**
 * @hime5 kiridashi.testing.studio-set
 * @stability unstable
 */
export const StudioSet = Context.Reference<Props>(
  "@kiridashi/server/imagined-studio/studio-set/StudioSet",
  {
    defaultValue: () => ({ movie: bytesOf(MOVIE_BYTES), voiceOf: bytesOf, webRoot: "" }),
  },
);

import { run } from "@r_masseater/node-repo/process";
import { Effect, Path, Schema, String as Str } from "effect";

/** @hime5 kiridashi-studio.release.download */
export interface Download {
  readonly into: string;
  readonly strip: "0" | "1";
  readonly url: string;
  readonly sha256: string;
}

/** @hime5 kiridashi-studio.release.tagged-error */
const taggedError = Schema.TaggedError;

export class WrongHash extends taggedError<WrongHash, { readonly brand: unique symbol }>()(
  "WrongHash",
  { message: Schema.String },
) {}

/** @stability unstable */
export const fetchChecked = Effect.fn(function* fetchChecked(
  { url, sha256 }: Pick<Download, "url" | "sha256">,
  directory: string,
) {
  const path = yield* Path.Path;
  const file = path.basename(new URL(url).pathname);
  yield* run("curl", ["-fsSL", "--retry", "5", "-o", file, url], { cwd: directory });
  const printed = yield* run("sha256sum", [file], { cwd: directory });
  if (!Str.startsWith(sha256)(printed)) {
    return yield* WrongHash.make({ message: `${url} の SHA-256 が違う: ${printed}` });
  }
  return file;
});

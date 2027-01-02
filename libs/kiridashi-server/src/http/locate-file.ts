import type { DroppedFile } from "@kiridashi/studio-schema";
import { Array as Arr, Context, Effect, FileSystem, Option, Path, pipe } from "effect";

import { listVideos } from "#/db/index.ts";

export class MovieFolders extends Context.Service<MovieFolders, readonly string[]>()(
  "@kiridashi/server/http/locate-file/MovieFolders",
) {}

/** @stability unstable */
export const locateFile = Effect.fn(function* locateFile({
  name,
  byteLength,
}: typeof DroppedFile.Type) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folders = yield* MovieFolders;
  const videos = yield* listVideos;
  const known = pipe(
    videos,
    Arr.map(({ sourcePath }) => path.dirname(sourcePath)),
  );
  const isSameFile = (candidate: string): Effect.Effect<boolean> =>
    pipe(
      fs.stat(candidate),
      Effect.map(({ size, type }) => type === "File" && Number(size) === byteLength),
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(false)),
      Effect.tapError((refusal) => Effect.logWarning("動画の候補を確かめられない", refusal)),
      Effect.orElseSucceed(() => false),
    );
  const found = yield* pipe(
    [...known, ...folders],
    Arr.dedupe,
    Arr.map((folder) => path.join(folder, path.basename(name))),
    Effect.findFirst(isSameFile),
  );
  return { sourcePath: Option.getOrNull(found) };
});

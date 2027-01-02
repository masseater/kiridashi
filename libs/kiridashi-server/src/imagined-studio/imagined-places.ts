import { Effect, Layer, Path } from "effect";

import { MovieFolders } from "#/http/index.ts";
import { BlobStore } from "#/storage/index.ts";
import { StudioPlaces } from "#/studio-places.ts";

import { StudioSet } from "./studio-set.ts";

/** @hime5 kiridashi.testing.movie-folders */
const Folders = Layer.effect(
  MovieFolders,
  Effect.gen(function* Folders_() {
    const { root } = yield* BlobStore;
    const path = yield* Path.Path;
    return [path.join(root, "movies")];
  }),
);

/** @hime5 kiridashi.testing.places */
const Places = Layer.effect(
  StudioPlaces,
  Effect.gen(function* Places_() {
    const { root } = yield* BlobStore;
    const { webRoot } = yield* StudioSet;
    return { dataDirectory: root, workerPath: "", webRoot, port: 0, releaseTag: "" };
  }),
);

/**
 * @hime5 kiridashi.testing.imagined-places
 * @stability unstable
 */
export const ImaginedPlaces = Layer.mergeAll(Folders, Places);

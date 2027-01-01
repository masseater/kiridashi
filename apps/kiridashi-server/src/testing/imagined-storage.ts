import { layer } from "@effect/platform-node/NodeServices";
import { Effect, Layer, pipe } from "effect";
import { SecureRandom } from "effect/crypto";

import { insertChunk, insertVideo, sqliteLedger } from "#/db/index.ts";
import { StudioEventsLive } from "#/pipeline/index.ts";
import { openBlobStore } from "#/storage/index.ts";

import { MOVIE } from "./imagined-movie.ts";

/** @hime5 kiridashi.testing.ground */
const Ground = Layer.mergeAll(StudioEventsLive, SecureRandom.layerWebCrypto, layer);

/** @stability unstable */
export const imaginedStorage = Effect.fn(function* imaginedStorage(root: string) {
  const places = Layer.mergeAll(openBlobStore(root), sqliteLedger(`${root}/kiridashi.sqlite`));
  return yield* pipe(places, Layer.provideMerge(Ground), Layer.build);
});

/** @stability unstable */
export const putMovie = Effect.fn(function* putMovie(sourcePath: string) {
  yield* insertVideo({ ...MOVIE, sourcePath });
  yield* insertChunk(MOVIE.videoId, "PROBE", { chunkKey: "0", payload: {} });
});

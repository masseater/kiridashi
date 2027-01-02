import { StagingArea } from "@kiridashi/executor";
import { Context, Effect, FileSystem, Layer, Path, pipe } from "effect";

import { LedgerError } from "#/ledger-error.ts";
import { newUlid } from "#/ulid.ts";

import { blobPath, isBlobPath } from "./blob-path.ts";
import type { BlobKey } from "./blob-path.ts";

/** @hime5 kiridashi.storage.staging */
const STAGING = "blobs/.tmp";

/** @hime5 kiridashi.storage.pools */
const POOLS = [STAGING, "blobs/work", "blobs/characters", "blobs/utterances"] as const;

export class BlobStore extends Context.Service<BlobStore, { readonly root: string }>()(
  "@kiridashi/server/storage/blob-store/BlobStore",
) {}

const unwritable = ({ message }: Readonly<{ message: string }>): LedgerError =>
  LedgerError.make({ message: `ファイルを読み書きできない: ${message}` });

/** @stability unstable */
export const openBlobStore = (
  root: string,
): Layer.Layer<BlobStore, LedgerError, FileSystem.FileSystem | Path.Path> =>
  Layer.effect(
    BlobStore,
    Effect.gen(function* openBlobStore_() {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* pipe(
        Effect.forEach(
          POOLS,
          (pool) => fs.makeDirectory(path.join(root, pool), { recursive: true }),
          { concurrency: 1, discard: true },
        ),
        Effect.mapError(unwritable),
      );
      return { root };
    }),
  );

/** @stability unstable */
export const pathOfBlob = Effect.fn(function* pathOfBlob(key: BlobKey) {
  const { root } = yield* BlobStore;
  const path = yield* Path.Path;
  const relative = blobPath(key);
  if (!isBlobPath(relative)) {
    return yield* LedgerError.make({ message: `保存先として使えないパス: ${relative}` });
  }
  return path.join(root, relative);
});

/**
 * @hime5 kiridashi.storage.new-staged-path
 * @stability unstable
 */
export const newStagedPath = Effect.gen(function* newStagedPath() {
  const { root } = yield* BlobStore;
  const path = yield* Path.Path;
  const ulid = yield* newUlid;
  return path.join(root, STAGING, `${ulid}.part`);
});

const syncToDisk = Effect.fn(function* syncToDisk(file: string) {
  const fs = yield* FileSystem.FileSystem;
  const handle = yield* fs.open(file, { flag: "r+" });
  yield* handle.sync;
}, Effect.scoped);

/** @stability unstable */
export const commitBlob = Effect.fn(function* commitBlob(stagedPath: string, key: BlobKey) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const target = yield* pathOfBlob(key);
  yield* syncToDisk(stagedPath);
  yield* fs.makeDirectory(path.dirname(target), { recursive: true });
  yield* fs.rename(stagedPath, target);
}, Effect.mapError(unwritable));

/** @stability unstable */
export const removeBlob = Effect.fn(function* removeBlob(key: BlobKey) {
  const fs = yield* FileSystem.FileSystem;
  const target = yield* pathOfBlob(key);
  yield* fs.remove(target, { force: true });
}, Effect.mapError(unwritable));

/** @stability unstable */
export const hasBlob = Effect.fn(function* hasBlob(key: BlobKey) {
  const fs = yield* FileSystem.FileSystem;
  const target = yield* pathOfBlob(key);
  return yield* fs.exists(target);
}, Effect.mapError(unwritable));

/**
 * @hime5 kiridashi.storage.clear-staging
 * @stability unstable
 */
export const clearStaging = Effect.gen(function* clearStaging() {
  const { root } = yield* BlobStore;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const staging = path.join(root, STAGING);
  yield* fs.remove(staging, { recursive: true, force: true });
  yield* fs.makeDirectory(staging, { recursive: true });
}).pipe(Effect.mapError(unwritable));

/**
 * @hime5 kiridashi.storage.staging-layer
 * @stability unstable
 */
export const StagingAreaLive = Layer.effect(
  StagingArea,
  Effect.gen(function* StagingAreaLive() {
    const context = yield* Effect.context<Effect.Services<typeof newStagedPath>>();
    return { newPath: pipe(newStagedPath, Effect.provide(context)) };
  }),
);

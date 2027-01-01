import type { FileSystem, Path } from "effect";
import type { SecureRandom } from "effect/crypto";
import type { SqlClient } from "effect/sql";

import type { BlobStore } from "#/storage/index.ts";

import type { LocalWorker } from "./local-worker.ts";
import type { MediaTools } from "./media-tools.ts";

/**
 * @hime5 kiridashi.pipeline.ledger-services
 * @stability unstable
 */
export type LedgerServices = SecureRandom.SecureRandom | SqlClient.SqlClient;

/**
 * @hime5 kiridashi.pipeline.storage-services
 * @stability unstable
 */
export type StorageServices = BlobStore | FileSystem.FileSystem | Path.Path;

/** @hime5 kiridashi.pipeline.worker-services */
export type WorkerServices = LocalWorker | MediaTools;

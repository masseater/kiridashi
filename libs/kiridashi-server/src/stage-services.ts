import {
  ColabOAuthClient,
  ColabRestExecutor,
  LocalSubprocessExecutor,
  StageRouter,
  WorkerBinary,
} from "@kiridashi/executor";
import { Effect, Layer, pipe } from "effect";
import { Aead, Digest, SecureRandom } from "effect/crypto";
import { Socket } from "effect/socket";

import { RoutingSettingsLive, TokenVaultLive, colabSettings } from "#/colab/index.ts";
import { StagingAreaLive } from "#/storage/index.ts";

import { oauthClient, remoteWorker } from "./studio-config.ts";

/**
 * @hime5 kiridashi.server.crypto
 * @stability unstable
 */
export const CryptoLive = pipe(
  Layer.mergeAll(Aead.layerWebCrypto, Digest.layerWebCrypto),
  Layer.provideMerge(SecureRandom.layerWebCrypto),
);

/** @hime5 kiridashi.server.colab-settings */
const ColabSettingsLive = Layer.unwrap(
  pipe(
    remoteWorker,
    Effect.map((worker) => colabSettings(worker)),
  ),
);

/** @hime5 kiridashi.server.executors */
const Executors = Layer.mergeAll(LocalSubprocessExecutor, ColabRestExecutor);

/** @hime5 kiridashi.server.stage-settings */
const Settings = Layer.mergeAll(
  RoutingSettingsLive,
  ColabSettingsLive,
  TokenVaultLive,
  StagingAreaLive,
  Socket.layerWebSocketConstructorGlobal,
  Layer.effect(ColabOAuthClient, oauthClient),
);

/** @stability unstable */
export const workerBinary = (path: string, modelDirectory: string): Layer.Layer<WorkerBinary> =>
  Layer.succeed(WorkerBinary, { path, modelDirectory });

/**
 * @hime5 kiridashi.server.stage-services
 * @stability unstable
 */
export const StageServices = pipe(
  StageRouter,
  Layer.provideMerge(Executors),
  Layer.provideMerge(Settings),
);

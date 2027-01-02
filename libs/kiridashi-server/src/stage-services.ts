import {
  ColabOAuthClient,
  ColabRestExecutor,
  LocalSubprocessExecutor,
  StageRouter,
  WorkerBinary,
} from "@kiridashi/executor";
import { Effect, Layer, Option, pipe } from "effect";
import { Aead, Digest, SecureRandom } from "effect/crypto";
import type { HttpClient } from "effect/http";
import { Socket } from "effect/socket";

import {
  RoutingSettingsLive,
  TokenVaultLive,
  colabSettings,
  releasedWorker,
} from "#/colab/index.ts";
import { StagingAreaLive } from "#/storage/index.ts";

import { givenWorker, oauthClient } from "./studio-config.ts";
import { StudioPlaces } from "./studio-places.ts";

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
  Effect.gen(function* ColabSettingsLive_() {
    const { releaseTag } = yield* StudioPlaces;
    const given = yield* givenWorker;
    const context = yield* Effect.context<HttpClient.HttpClient>();
    const released = pipe(
      releasedWorker(releaseTag),
      Effect.tapError((refusal) =>
        Effect.logWarning("配布した Linux 版のワーカーを調べられない", refusal),
      ),
      Effect.orElseSucceed(() => Option.none()),
      Effect.provide(context),
    );
    return colabSettings(
      pipe(given, Option.match({ onNone: () => released, onSome: Effect.succeedSome })),
    );
  }),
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

import { ColabSettings, RoutingSettings } from "@kiridashi/executor";
import type { ColabGpuTier } from "@kiridashi/studio-schema";
import { Effect, Layer, Option, pipe } from "effect";
import type { SqlClient } from "effect/sql";

import { readSettings } from "#/db/index.ts";
import { CurrentVideo, StudioEvents } from "#/pipeline/index.ts";

type FallbackNotice = Parameters<RoutingSettings["Service"]["onFallback"]>[0];

/**
 * @hime5 kiridashi.colab.routing-settings-layer
 * @stability unstable
 */
export const RoutingSettingsLive = Layer.effect(
  RoutingSettings,
  Effect.gen(function* RoutingSettingsLive() {
    const { publish } = yield* StudioEvents;
    const context = yield* Effect.context<SqlClient.SqlClient>();
    return {
      current: pipe(readSettings, Effect.orDie, Effect.provide(context)),
      onFallback: Effect.fn(function* onFallback(notice: FallbackNotice) {
        const current = yield* CurrentVideo;
        yield* pipe(
          current,
          Option.match({
            onNone: () => Effect.void,
            onSome: (videoId) => publish({ _tag: "BackendFallbackTriggered", videoId, ...notice }),
          }),
        );
      }),
    };
  }),
);

/** @stability unstable */
export const colabSettings = (
  worker: ColabSettings["Service"]["worker"],
): Layer.Layer<ColabSettings, never, SqlClient.SqlClient> =>
  Layer.effect(
    ColabSettings,
    Effect.gen(function* colabSettings_() {
      const context = yield* Effect.context<SqlClient.SqlClient>();
      const preferredGpu: Effect.Effect<typeof ColabGpuTier.Type> = pipe(
        readSettings,
        Effect.map(({ colabGpuPreference }) => colabGpuPreference),
        Effect.orDie,
        Effect.provide(context),
      );
      return { worker, preferredGpu };
    }),
  );

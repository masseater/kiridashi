import type { AppRouting, GpuStageName } from "@kiridashi/studio-schema";
import { Context } from "effect";
import type { Effect } from "effect";

/** @hime5 kiridashi.executor.fallback-notice */
export type FallbackNotice = Readonly<{
  stage: typeof GpuStageName.Type;
  chunkKey: string;
  reason: string;
}>;

export class RoutingSettings extends Context.Service<
  RoutingSettings,
  {
    readonly current: Effect.Effect<typeof AppRouting.Type>;
    readonly onFallback: (notice: FallbackNotice) => Effect.Effect<void>;
  }
>()("@kiridashi/executor/routing-settings/RoutingSettings") {}

import type { ColabGpuTier } from "@kiridashi/studio-schema";
import { Context } from "effect";
import type { Effect, Option } from "effect";

/** @hime5 kiridashi.colab.remote-worker */
export type RemoteWorker = Readonly<{ archiveUrl: string; sha256: string }>;

export class ColabSettings extends Context.Service<
  ColabSettings,
  {
    readonly worker: Effect.Effect<Option.Option<RemoteWorker>>;
    readonly preferredGpu: Effect.Effect<typeof ColabGpuTier.Type>;
  }
>()("@kiridashi/executor/colab-settings/ColabSettings") {}

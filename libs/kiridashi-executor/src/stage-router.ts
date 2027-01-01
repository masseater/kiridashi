import { Effect, Layer, pipe } from "effect";

import { ColabExecutor } from "./colab-executor.ts";
import { LocalExecutor } from "./local-executor.ts";
import { RoutingSettings } from "./routing-settings.ts";
import { FAILURE } from "./stage-error.ts";
import type { StageExecutionError } from "./stage-error.ts";
import { StageExecutor } from "./stage-executor.ts";
import type { StageExecution } from "./stage-executor.ts";

const isUnavailable = ({ reason }: StageExecutionError): boolean =>
  reason === FAILURE.colabUnavailable || reason === FAILURE.colabDisconnected;

/** @hime5 kiridashi.executor.router-layer */
export const StageRouter = Layer.effect(
  StageExecutor,
  Effect.gen(function* StageRouter() {
    const settings = yield* RoutingSettings;
    const local = yield* LocalExecutor;
    const colab = yield* ColabExecutor;

    const execute: StageExecution["execute"] = Effect.fn(function* execute(request, onProgress) {
      const { stage, chunkKey } = request;
      const { routing, autoFallbackToLocal } = yield* settings.current;
      if (routing[stage] === "local") {
        return yield* local.execute(request, onProgress);
      }
      return yield* pipe(
        colab.execute(request, onProgress),
        Effect.catchIf(
          (error) => autoFallbackToLocal && isUnavailable(error),
          (error) =>
            pipe(
              settings.onFallback({ stage, chunkKey, reason: error.message }),
              Effect.andThen(local.execute(request, onProgress)),
            ),
        ),
      );
    });

    return { execute };
  }),
);

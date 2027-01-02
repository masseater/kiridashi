import { runWorker, workerFailed } from "@kiridashi/executor";
import { Context, Effect, Layer, Schema, pipe } from "effect";

import { LedgerError } from "#/ledger-error.ts";

type WorkerFailure = Effect.Error<ReturnType<typeof runWorker>>;

export type ProgressListener = Parameters<typeof runWorker>[2];

/** @hime5 kiridashi.pipeline.worker-job */
export type WorkerJob = Readonly<{
  subcommand: "probe" | "separate" | "transcribe" | "slice" | "slice-video";
  manifest: Schema.Json;
}>;

export class LocalWorker extends Context.Service<
  LocalWorker,
  {
    readonly run: (
      job: WorkerJob,
      onProgress: ProgressListener,
    ) => Effect.Effect<unknown, WorkerFailure>;
  }
>()("@kiridashi/server/pipeline/local-worker/LocalWorker") {}

/**
 * @hime5 kiridashi.pipeline.local-worker-layer
 * @stability unstable
 */
export const LocalWorkerLive = Layer.effect(
  LocalWorker,
  Effect.gen(function* LocalWorkerLive() {
    const context = yield* Effect.context<Effect.Services<ReturnType<typeof runWorker>>>();
    return {
      run: (
        { subcommand, manifest }: WorkerJob,
        onProgress: ProgressListener,
      ): Effect.Effect<unknown, WorkerFailure> =>
        pipe(
          runWorker(subcommand, manifest, onProgress),
          Effect.flatMap((result) =>
            Effect.fromOption(result, () =>
              workerFailed(`kiridashi-worker ${subcommand} ended without a result`),
            ),
          ),
          Effect.provide(context),
        ),
    };
  }),
);

export const silently: ProgressListener = () => Effect.void;

export const decodeAnswer = <Result extends Schema.ConstraintDecoder<unknown>>(
  result: Result,
  answer: unknown,
): Effect.Effect<Result["Type"], LedgerError> =>
  pipe(
    Schema.decodeUnknownEffect(result)(answer),
    Effect.mapError(({ message }) =>
      LedgerError.make({ message: `ワーカーの答えを読めない: ${message}` }),
    ),
  );

export const runLocally = Effect.fn(
  function* runLocally<Result extends Schema.ConstraintDecoder<unknown>>(
    job: WorkerJob,
    result: Result,
    onProgress: ProgressListener = silently,
  ) {
    const worker = yield* LocalWorker;
    const answer = yield* worker.run(job, onProgress);
    return yield* decodeAnswer(result, answer);
  },
  Effect.mapError(({ message }) => LedgerError.make({ message })),
);

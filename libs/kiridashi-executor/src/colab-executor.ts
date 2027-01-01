import {
  Array as Arr,
  Context,
  Effect,
  HashSet,
  Layer,
  Number as Num,
  Option,
  RcRef,
  Ref,
  Scope,
  pipe,
} from "effect";

import type { ColabError } from "./colab-error.ts";
import { acquireSession, sweepOrphans } from "./colab-session.ts";
import type { ColabSession } from "./colab-session.ts";
import { resultOf, runRemotely, stageFailure } from "./colab-stage.ts";
import type { StageExecutionError } from "./stage-error.ts";
import { MAX_REMOTE_UPLOAD_BYTES } from "./stage-executor.ts";
import type { ProgressListener, StageExecution, StageJob } from "./stage-executor.ts";

/** @hime5 kiridashi.colab.session-lease */
type SessionLease = RcRef.RcRef<ColabSession, ColabError>;

/** @hime5 kiridashi.colab.current-lease */
const CurrentLease = Context.Reference<Option.Option<SessionLease>>(
  "@kiridashi/executor/CurrentLease",
  { defaultValue: Option.none },
);

export class ColabExecutor extends Context.Service<
  ColabExecutor,
  StageExecution & {
    readonly withSession: <Value, Err, Req>(
      use: Effect.Effect<Value, Err, Req>,
    ) => Effect.Effect<Value, Err, Req>;
    readonly sweepOrphans: Effect.Effect<void, ColabError>;
  }
>()("@kiridashi/executor/colab-executor/ColabExecutor") {}

const executeIn = Effect.fn(function* executeIn(
  request: StageJob,
  lease: SessionLease,
  onProgress: ProgressListener,
) {
  const session = yield* pipe(
    RcRef.get(lease),
    Effect.mapError(({ message }) => stageFailure(request, "COLAB_QUOTA_OR_UNAVAILABLE", message)),
  );
  const { outcome, outputTempPaths } = yield* pipe(
    runRemotely(request, session, onProgress),
    Effect.mapError(({ message }) => stageFailure(request, "COLAB_DISCONNECTED", message)),
    Effect.tapError(() => RcRef.invalidate(lease)),
  );
  const resultJson = yield* resultOf(request, outcome);
  return { executedBackend: "colab" as const, resultJson, outputTempPaths };
}, Effect.scoped);

const refuseLargeUpload = (request: StageJob): Effect.Effect<void, StageExecutionError> => {
  const total = Num.sumAll(
    pipe(
      request.inputFiles,
      Arr.map(({ byteLength }) => byteLength),
    ),
  );
  if (total > MAX_REMOTE_UPLOAD_BYTES) {
    return Effect.fail(
      stageFailure(
        request,
        "REMOTE_UPLOAD_LIMIT_EXCEEDED",
        `${String(total)} bytes を Colab へ送ろうとした`,
      ),
    );
  }
  return Effect.void;
};

/**
 * @hime5 kiridashi.colab.executor-layer
 * @stability unstable
 */
export const ColabRestExecutor = Layer.effect(
  ColabExecutor,
  Effect.gen(function* makeColabExecutor() {
    const active = yield* Ref.make(HashSet.empty<string>());
    const everything = yield* Effect.context<
      | Effect.Services<ReturnType<typeof runRemotely>>
      | Exclude<Effect.Services<ReturnType<typeof acquireSession>>, Scope.Scope>
    >();
    const context = pipe(everything, Context.omit(Scope.Scope));
    const makeLease = RcRef.make({
      acquire: pipe(acquireSession(active), Effect.provide(context)),
      idleTimeToLive: "1 day",
    });

    return {
      execute: Effect.fn(
        function* execute(request: StageJob, onProgress: ProgressListener) {
          yield* refuseLargeUpload(request);
          const held = yield* CurrentLease;
          const lease = yield* pipe(
            held,
            Option.match({ onNone: () => makeLease, onSome: Effect.succeed }),
          );
          return yield* executeIn(request, lease, onProgress);
        },
        Effect.scoped,
        Effect.provide(context),
      ),
      withSession: <Value, Err, Req>(
        use: Effect.Effect<Value, Err, Req>,
      ): Effect.Effect<Value, Err, Req> =>
        pipe(
          makeLease,
          Effect.flatMap((lease) =>
            pipe(use, Effect.provideService(CurrentLease, Option.some(lease))),
          ),
          Effect.scoped,
        ),
      sweepOrphans: pipe(sweepOrphans(active), Effect.provide(context)),
    };
  }),
);

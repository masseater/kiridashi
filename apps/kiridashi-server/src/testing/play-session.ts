import type { AppRouting } from "@kiridashi/studio-schema";
import { ONE, ZERO } from "@kiridashi/studio-schema";
import { Deferred, Effect, FileSystem, Layer, Ref, pipe } from "effect";
import type { SqlClient } from "effect/sql";

import { saveSettings } from "#/db/index.ts";
import { Orchestrator, recover } from "#/pipeline/index.ts";

import { ImaginedPipeline } from "./imagined-pipeline.ts";
import { StepGate } from "./step-gate.ts";

/** @hime5 kiridashi.testing.session-plan */
export type SessionPlan = Readonly<{
  crashAt: number;
  isWorkLost: boolean;
  switchAt: number;
  routing: (typeof AppRouting.Type)["routing"];
}>;

/** @hime5 kiridashi.testing.crashed */
type Crashed = Deferred.Deferred<true>;

/** @hime5 kiridashi.testing.steps */
type Steps = Readonly<{ count: Ref.Ref<number>; crashed: Crashed }>;

const plannedGate = (
  { crashAt, isWorkLost, switchAt, routing }: SessionPlan,
  { count, crashed }: Steps,
): Layer.Layer<StepGate, never, SqlClient.SqlClient> =>
  Layer.effect(
    StepGate,
    Effect.gen(function* plannedGate_() {
      const context = yield* Effect.context<SqlClient.SqlClient>();
      const switchRouting = pipe(
        saveSettings({ routing, colabGpuPreference: "A100", autoFallbackToLocal: true }),
        Effect.orDie,
        Effect.provide(context),
      );
      const crash = pipe(Deferred.succeed(crashed, true), Effect.andThen(Effect.never));
      return {
        around: (work) =>
          Effect.gen(function* around() {
            const step = yield* Ref.updateAndGet(count, (before) => before + ONE);
            yield* Effect.when(switchRouting, Effect.succeed(step === switchAt));
            yield* Effect.when(crash, Effect.succeed(step === crashAt && !isWorkLost));
            const value = yield* work;
            yield* Effect.when(crash, Effect.succeed(step === crashAt));
            return value;
          }),
      };
    }),
  );

const leaveHalfWrittenFile = Effect.fn(function* leaveHalfWrittenFile(root: string) {
  const fs = yield* FileSystem.FileSystem;
  yield* fs.writeFileString(`${root}/blobs/.tmp/half-written.part`, "half");
});

/** @stability unstable */
export const playSession = Effect.fn(function* playSession(root: string, plan: SessionPlan) {
  const count = yield* Ref.make(ZERO);
  const crashed = yield* Deferred.make<true>();
  const play = Effect.gen(function* play() {
    const orchestrator = yield* Orchestrator;
    yield* recover;
    yield* Effect.raceFirst(orchestrator.awaitIdle, Deferred.await(crashed));
  });
  const gate = plannedGate(plan, { count, crashed });
  const pipeline = pipe(ImaginedPipeline, Layer.provide(gate));
  yield* pipe(
    Layer.build(pipeline),
    Effect.flatMap((context) => Effect.provide(play, context)),
    Effect.scoped,
  );
  const isCrashed = yield* Deferred.isDone(crashed);
  yield* Effect.when(leaveHalfWrittenFile(root), Effect.succeed(isCrashed));
  return yield* Ref.get(count);
});

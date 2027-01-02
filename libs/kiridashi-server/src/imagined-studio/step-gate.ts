import { Context } from "effect";
import type { Effect } from "effect";

export class StepGate extends Context.Service<
  StepGate,
  {
    readonly around: <Value, Err, Req>(
      work: Effect.Effect<Value, Err, Req>,
    ) => Effect.Effect<Value, Err, Req>;
  }
>()("@kiridashi/server/imagined-studio/step-gate/StepGate") {}

import { Context } from "effect";
import type { Effect } from "effect";

export class StagingArea extends Context.Service<
  StagingArea,
  { readonly newPath: Effect.Effect<string> }
>()("@kiridashi/executor/staging-area/StagingArea") {}

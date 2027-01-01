import { Context } from "effect";

export class WorkerBinary extends Context.Service<
  WorkerBinary,
  { readonly path: string; readonly modelDirectory: string }
>()("@kiridashi/executor/worker-binary/WorkerBinary") {}

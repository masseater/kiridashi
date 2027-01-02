import { StageExecutor } from "@kiridashi/executor";
import { ONE, TWO } from "@kiridashi/studio-schema";
import type { ExecutedBackend, GpuStageName } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, FileSystem, Option, Record as Rec, Schema, pipe } from "effect";
import type { Scope } from "effect";

import { LedgerError } from "#/ledger-error.ts";
import { newStagedPath, pathOfBlob } from "#/storage/index.ts";
import type { BlobKey } from "#/storage/index.ts";

import { decodeAnswer } from "./local-worker.ts";
import type { ProgressListener } from "./local-worker.ts";
import { MediaTools } from "./media-tools.ts";

/** @hime5 kiridashi.pipeline.excerpt-step-ms */
const EXCERPT_STEP_MS = 10;

type Execute = StageExecutor["Service"]["execute"];

type InputFile = Parameters<Execute>[0]["inputFiles"][number];

export type StageJob<Manifest extends Schema.ConstraintCodec<unknown, Schema.Json>> = Readonly<{
  stage: typeof GpuStageName.Type;
  chunkKey: string;
  schema: Manifest;
  manifest: Manifest["Type"];
  inputs: readonly InputFile[];
  outputs?: readonly string[];
}>;

export type StageAnswer<Result> = Readonly<{
  backend: typeof ExecutedBackend.Type;
  result: Result;
  outputs: Readonly<Record<string, string>>;
}>;

/** @stability unstable */
export const inputFile = Effect.fn(function* inputFile(logicalName: string, localPath: string) {
  const fs = yield* FileSystem.FileSystem;
  const { size } = yield* pipe(
    fs.stat(localPath),
    Effect.mapError(({ message }) => LedgerError.make({ message })),
  );
  return { logicalName, localPath, byteLength: Number(size) } satisfies InputFile;
});

export const askStage = Effect.fn(function* askStage<
  Manifest extends Schema.ConstraintCodec<unknown, Schema.Json>,
  Result extends Schema.ConstraintDecoder<unknown>,
>(job: StageJob<Manifest>, resultSchema: Result, onProgress: ProgressListener) {
  const { stage, chunkKey, schema, manifest, inputs, outputs = [] } = job;
  const executor = yield* StageExecutor;
  const manifestJson = yield* pipe(manifest, Schema.encodeEffect(schema), Effect.orDie);
  const answer = yield* executor.execute(
    { stage, chunkKey, manifestJson, inputFiles: inputs, expectedOutputs: outputs },
    onProgress,
  );
  const result = yield* decodeAnswer(resultSchema, answer.resultJson);
  return {
    backend: answer.executedBackend,
    result,
    outputs: answer.outputTempPaths,
  } satisfies StageAnswer<Result["Type"]>;
});

export const outputOf = (
  { outputs }: StageAnswer<unknown>,
  name: string,
): Effect.Effect<string, LedgerError> =>
  pipe(Rec.get(outputs, name), (path) =>
    Effect.fromOption(path, () => LedgerError.make({ message: `${name} が返ってこなかった` })),
  );

export const backendOf = (answers: readonly StageAnswer<unknown>[]): typeof ExecutedBackend.Type =>
  pipe(
    Arr.head(answers),
    Option.match({ onNone: () => "local", onSome: ({ backend }) => backend }),
  );

/** @hime5 kiridashi.pipeline.out-of-memory */
const OutOfMemory = Schema.Struct({ reason: Schema.Literal("CUDA_OOM") });

const isOutOfMemory = Schema.is(OutOfMemory);

export const inHalves = <Item, Value, Err, Req>(
  items: readonly Item[],
  run: (part: readonly Item[]) => Effect.Effect<Value, Err, Req>,
): Effect.Effect<readonly Value[], Err, Req> => {
  const middle = Math.floor(Arr.length(items) / TWO);
  const halves = [pipe(items, Arr.take(middle)), pipe(items, Arr.drop(middle))];
  return pipe(
    run(items),
    Effect.map(Arr.of),
    Effect.catchIf(
      (error) => isOutOfMemory(error) && middle >= ONE,
      () =>
        pipe(
          Effect.forEach(halves, (half) => inHalves(half, run), { concurrency: 1 }),
          Effect.map(Arr.flatten),
        ),
    ),
  );
};

/** @stability unstable */
export const discardStaged = Effect.fn(function* discardStaged(path: string) {
  const fs = yield* FileSystem.FileSystem;
  yield* pipe(fs.remove(path, { recursive: true, force: true }), Effect.ignore({ log: "Warn" }));
});

/**
 * @hime5 kiridashi.pipeline.staged-path
 * @stability unstable
 */
export const stagedPath = Effect.acquireRelease(newStagedPath, (path) => discardStaged(path));

/** @hime5 kiridashi.pipeline.audio-range */
type AudioRange = Readonly<{ startMs: number; endMs: number }>;

/** @hime5 kiridashi.pipeline.cut-excerpt */
type Excerpt = Readonly<{ file: InputFile; offsetMs: number }>;

const cutExcerpt = Effect.fn(function* cutExcerpt(key: BlobKey, range: AudioRange) {
  const source = yield* pathOfBlob(key);
  const tools = yield* MediaTools;
  const target = yield* stagedPath;
  const startMs = Math.floor(range.startMs / EXCERPT_STEP_MS) * EXCERPT_STEP_MS;
  const endMs = Math.ceil(range.endMs / EXCERPT_STEP_MS) * EXCERPT_STEP_MS;
  yield* tools.cutFlac({ source, startMs, endMs, target });
  const file = yield* inputFile("excerpt.flac", target);
  return { file, offsetMs: startMs };
});

/** @stability unstable */
export const withExcerpt = <Value, Err, Req>(
  key: BlobKey,
  range: AudioRange,
  use: (excerpt: Excerpt) => Effect.Effect<Value, Err, Req>,
): Effect.Effect<
  Value,
  Effect.Error<ReturnType<typeof cutExcerpt>> | Err,
  Exclude<Effect.Services<ReturnType<typeof cutExcerpt>> | Req, Scope.Scope>
> => pipe(cutExcerpt(key, range), Effect.flatMap(use), Effect.scoped);

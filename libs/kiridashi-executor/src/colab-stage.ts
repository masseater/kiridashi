import { VlmSelection, ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Schema, Stream, String as Str, pipe } from "effect";

import { createJob, runJob } from "./colab-job.ts";
import type { JobOutcome } from "./colab-job.ts";
import { download, upload, uploadText } from "./colab-jupyter.ts";
import type { ColabSession } from "./colab-session.ts";
import { pathsByName, subcommandOf, withFields, withPaths } from "./manifest-files.ts";
import type { NamedPath } from "./manifest-files.ts";
import { StageExecutionError } from "./stage-error.ts";
import type { ProgressListener, StageJob } from "./stage-executor.ts";
import { StagingArea } from "./staging-area.ts";
import { isOutOfMemory, lastResult } from "./worker-output.ts";

/** @hime5 kiridashi.colab.encode-manifest */
const encodeManifest = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

export const stageFailure = (
  { stage }: StageJob,
  reason: StageExecutionError["reason"],
  message: string,
): StageExecutionError =>
  StageExecutionError.make({
    stage,
    backend: "colab",
    reason,
    message,
    retryable: reason !== "SCHEMA_MISMATCH" && reason !== "REMOTE_UPLOAD_LIMIT_EXCEEDED",
  });

const remoteManifest = Effect.fn(function* remoteManifest(
  { manifestJson, inputFiles, expectedOutputs }: StageJob,
  { vramGb }: ColabSession,
) {
  const inputs = pipe(
    inputFiles,
    Arr.map(({ logicalName }) => ({ logicalName, path: logicalName })),
  );
  const outputs = pipe(
    expectedOutputs,
    Arr.map((logicalName) => ({ logicalName, path: logicalName })),
  );
  const forColab = withFields((fields) => ({
    ...fields,
    ...("modelTier" in fields && { modelTier: VlmSelection.vlmModelForVram(vramGb) }),
    ...(fields["modelVariant"] === "large-v3-turbo-q8_0" && {
      modelVariant: "large-v3-turbo-f16",
    }),
  }));
  return yield* pipe(
    manifestJson,
    withPaths(inputs, outputs),
    forColab,
    encodeManifest,
    Effect.orDie,
  );
});

/** @stability unstable */
export const runRemotely = Effect.fn(function* runRemotely(
  request: StageJob,
  session: ColabSession,
  onProgress: ProgressListener,
) {
  const { runtime } = session;
  const staging = yield* StagingArea;
  const directory = yield* createJob(runtime);
  yield* Effect.forEach(
    request.inputFiles,
    ({ logicalName, localPath }) => upload(runtime, localPath, `${directory}/${logicalName}`),
    { concurrency: 1, discard: true },
  );
  const manifest = yield* remoteManifest(request, session);
  yield* uploadText(runtime, `${directory}/manifest.json`, manifest);
  const outcome = yield* runJob(
    { runtime, directory },
    `KIRIDASHI_MODEL_DIR=/content/kiridashi-models /tmp/kiridashi-worker ${subcommandOf(request)} --manifest manifest.json`,
    onProgress,
  );
  const outputs: readonly NamedPath[] = yield* Effect.forEach(
    pipe(
      request.expectedOutputs,
      Arr.filter(() => outcome.exitCode < ONE),
    ),
    (logicalName) =>
      pipe(
        staging.newPath,
        Effect.tap((path) => download(runtime, `${directory}/${logicalName}`, path)),
        Effect.map((path) => ({ logicalName, path })),
      ),
    { concurrency: 1 },
  );
  return { outcome, outputTempPaths: pathsByName(outputs) };
});

export const resultOf = Effect.fn(function* resultOf(
  request: StageJob,
  { exitCode, output, log }: JobOutcome,
) {
  if (isOutOfMemory(exitCode, log)) {
    return yield* stageFailure(request, "CUDA_OOM", log);
  }
  if (exitCode >= ONE) {
    return yield* stageFailure(request, "WORKER_NONZERO_EXIT", log);
  }
  const result = yield* lastResult(Stream.fromIterable(Str.split("\n")(output)), () => Effect.void);
  return yield* Effect.fromOption(result, () =>
    stageFailure(request, "SCHEMA_MISMATCH", "kiridashi-worker ended without a result"),
  );
});

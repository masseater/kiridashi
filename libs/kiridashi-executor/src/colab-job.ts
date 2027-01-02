import { ONE } from "@kiridashi/studio-schema";
import {
  Array as Arr,
  Effect,
  Number as Num,
  Option,
  Schedule,
  Schema,
  Stream,
  String as Str,
  pipe,
} from "effect";
import { SecureRandom } from "effect/crypto";

import type { ColabError } from "./colab-error.ts";
import { makeDirectory, readText, runInKernel, uploadText } from "./colab-jupyter.ts";
import type { JupyterRuntime } from "./colab-jupyter.ts";
import type { ProgressListener } from "./stage-executor.ts";
import { lastResult } from "./worker-output.ts";

/** @hime5 kiridashi.colab.jobs-directory */
export const JOBS_DIRECTORY = "content/kiridashi";

/** @hime5 kiridashi.colab.job-poll */
const JOB_POLL = Schedule.spaced("2 seconds");

/** @hime5 kiridashi.colab.lost-polls */
const LOST_POLLS = 5;

/** @hime5 kiridashi.colab.lost-poll-retry */
const LOST_POLL_RETRY = Schedule.spaced("3 seconds").pipe(Schedule.upTo({ times: LOST_POLLS }));

/** @hime5 kiridashi.colab.encode-python-text */
const encodePythonText = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/** @hime5 kiridashi.colab.job-outcome */
export type JobOutcome = Readonly<{ exitCode: number; output: string; log: string }>;

/** @stability unstable */
export const createJob = Effect.fn(function* createJob(runtime: JupyterRuntime) {
  const random = yield* SecureRandom.SecureRandom;
  const directory = `${JOBS_DIRECTORY}/${yield* random.ulid}`;
  yield* makeDirectory(runtime, directory);
  return directory;
});

const launch = Effect.fn(function* launch(
  runtime: JupyterRuntime,
  directory: string,
  script: string,
) {
  const lines = [
    `cd /${directory}`,
    `( ${script} ) > stdout 2> stderr`,
    "echo $? > exit.part",
    "mv exit.part exit",
    "",
  ];
  const path = yield* pipe(encodePythonText(`/${directory}/run.sh`), Effect.orDie);
  yield* uploadText(runtime, `${directory}/stdout`, "");
  yield* uploadText(runtime, `${directory}/run.sh`, Arr.join(lines, "\n"));
  yield* runInKernel(
    runtime,
    `import subprocess\nsubprocess.Popen(["bash", ${path}], start_new_session=True)`,
  );
});

const readExit = (
  runtime: JupyterRuntime,
  directory: string,
): Effect.Effect<Option.Option<number>, ColabError, Effect.Services<ReturnType<typeof readText>>> =>
  pipe(
    readText(runtime, `${directory}/exit`),
    Effect.map((text) => Num.parse(Str.trim(text))),
    Effect.catchIf(
      ({ isMissing }) => isMissing,
      () => Effect.succeedNone,
    ),
  );

const reportLatest = (output: string, onProgress: ProgressListener): Effect.Effect<void> =>
  pipe(
    Str.trim(output),
    Str.split("\n"),
    Arr.takeRight(ONE),
    Stream.fromIterable,
    (lines) => lastResult(lines, onProgress),
    Effect.asVoid,
  );

const look = Effect.fn(function* look(
  runtime: JupyterRuntime,
  directory: string,
  onProgress: ProgressListener,
) {
  const output = yield* readText(runtime, `${directory}/stdout`);
  yield* reportLatest(output, onProgress);
  return yield* readExit(runtime, directory);
}, Effect.retry(LOST_POLL_RETRY));

/** @stability unstable */
export const runJob = Effect.fn(function* runJob(
  { runtime, directory }: Readonly<{ runtime: JupyterRuntime; directory: string }>,
  script: string,
  onProgress: ProgressListener,
) {
  yield* launch(runtime, directory, script);
  const exit = yield* pipe(
    look(runtime, directory, onProgress),
    Effect.repeat({ schedule: JOB_POLL, until: Option.isSome }),
  );
  return {
    exitCode: Option.getOrElse(exit, () => ONE),
    output: yield* readText(runtime, `${directory}/stdout`),
    log: yield* readText(runtime, `${directory}/stderr`),
  } satisfies JobOutcome;
});

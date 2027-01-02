import { ColabGpuTier, ONE } from "@kiridashi/studio-schema";
import {
  Array as Arr,
  Effect,
  HashSet,
  Number as Num,
  Option,
  Ref,
  String as Str,
  pipe,
} from "effect";
import { SecureRandom } from "effect/crypto";

import { ColabError } from "./colab-error.ts";
import { JOBS_DIRECTORY, createJob, runJob } from "./colab-job.ts";
import { makeDirectory } from "./colab-jupyter.ts";
import type { JupyterRuntime, RuntimeConnection } from "./colab-jupyter.ts";
import { MANAGED_PREFIX, createRuntime, deleteRuntime, listRuntimes } from "./colab-rest-client.ts";
import { ColabSettings } from "./colab-settings.ts";

/** @hime5 kiridashi.colab.mebibytes-per-gibibyte */
const MEBIBYTES_PER_GIBIBYTE = 1024;

/** @hime5 kiridashi.colab.active-runtimes */
export type ActiveRuntimes = Ref.Ref<HashSet.HashSet<string>>;

class ColabSession {
  public readonly runtime: JupyterRuntime;
  public readonly vramGb: number;

  public constructor(runtime: JupyterRuntime, vramGb: number) {
    this.runtime = runtime;
    this.vramGb = vramGb;
  }
}

export type { ColabSession };

const firstWorking = (
  runtimeId: string,
  accelerators: readonly (typeof ColabGpuTier.Type)[],
): ReturnType<typeof createRuntime> =>
  pipe(
    accelerators,
    Arr.map((accelerator) => createRuntime(runtimeId, accelerator)),
    Effect.firstSuccessOf,
  );

const reserveRuntime = Effect.fn(function* reserveRuntime(active: ActiveRuntimes) {
  const random = yield* SecureRandom.SecureRandom;
  const ulid = yield* random.ulid;
  const runtimeId = `${MANAGED_PREFIX}${Str.toLowerCase(ulid)}`;
  const claim = Ref.update(active, HashSet.add(runtimeId));
  const unclaim = Ref.update(active, HashSet.remove(runtimeId));
  const destroy = pipe(
    deleteRuntime(runtimeId),
    Effect.ignore({ log: "Warn" }),
    Effect.andThen(unclaim),
  );
  yield* Effect.acquireRelease(claim, () => destroy);
  return runtimeId;
});

const silent = (): Effect.Effect<void> => Effect.void;

const installWorker = Effect.fn(function* installWorker(runtime: JupyterRuntime) {
  const { worker } = yield* ColabSettings;
  const found = yield* worker;
  const { archiveUrl, sha256 } = yield* Effect.fromOption(found, () =>
    ColabError.because("Linux 版 kiridashi-worker の配布先が分からない"),
  );
  const directory = yield* createJob(runtime);
  const commands = [
    `curl -fsSL --retry 3 -o worker.tar.gz '${archiveUrl}'`,
    `echo '${sha256}  worker.tar.gz' | sha256sum -c - >&2`,
    "tar -xzf worker.tar.gz -C /tmp",
    "chmod +x /tmp/kiridashi-worker",
    "nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits",
  ];
  const { exitCode, output, log } = yield* runJob(
    { runtime, directory },
    Arr.join(commands, " && "),
    silent,
  );
  const mebibytes = pipe(Str.trim(output), Num.parse);
  if (exitCode >= ONE || Option.isNone(mebibytes)) {
    return yield* ColabError.because(`ランタイムを準備できない: ${log}`);
  }
  return mebibytes.value / MEBIBYTES_PER_GIBIBYTE;
});

/** @stability unstable */
export const acquireSession = Effect.fn(function* acquireSession(active: ActiveRuntimes) {
  const { preferredGpu } = yield* ColabSettings;
  const preferred = yield* preferredGpu;
  const runtimeId = yield* reserveRuntime(active);
  yield* firstWorking(
    runtimeId,
    pipe(
      ColabGpuTier.literals,
      Arr.dropWhile((accelerator) => accelerator !== preferred),
    ),
  );
  const runtime = {
    runtimeId,
    connection: yield* Ref.make<Option.Option<RuntimeConnection>>(Option.none()),
  };
  yield* makeDirectory(runtime, JOBS_DIRECTORY);
  const vramGb = yield* installWorker(runtime);
  return new ColabSession(runtime, vramGb);
});

/** @stability unstable */
export const sweepOrphans = Effect.fn(function* sweepOrphans(active: ActiveRuntimes) {
  const runtimeIds = yield* listRuntimes;
  const inUse = yield* Ref.get(active);
  const orphans = pipe(
    runtimeIds,
    Arr.filter((id) => Str.startsWith(MANAGED_PREFIX)(id) && !HashSet.has(inUse, id)),
  );
  yield* Effect.forEach(orphans, deleteRuntime, { concurrency: 1, discard: true });
});

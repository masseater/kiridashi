import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { layerWebSocketConstructor } from "@effect/platform-node/NodeSocket";
import { afterEach, expect, layer } from "@effect/vitest";
import { fakeColab, whileTimePasses } from "@kiridashi/imagined/colab";
import { ONE, ZERO } from "@kiridashi/studio-schema";
import type { AppRouting } from "@kiridashi/studio-schema";
import {
  Array as Arr,
  Context,
  Effect,
  FileSystem,
  Layer,
  MutableList,
  Option,
  Redacted,
  Ref,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { Digest, SecureRandom } from "effect/crypto";
import { FetchHttpClient } from "effect/http";

import {
  ColabExecutor,
  ColabOAuthClient,
  ColabRestExecutor,
  ColabSettings,
  LocalSubprocessExecutor,
  RoutingSettings,
  StageExecutor,
  StageRouter,
  StagingArea,
  TokenVault,
  WorkerBinary,
  inputReference,
  outputReference,
} from "./index.ts";
import { MAX_REMOTE_UPLOAD_BYTES } from "./stage-executor.ts";

type StageExecution = StageExecutor["Service"];

type Answer = ReturnType<StageExecution["execute"]>;

/** @hime5 executor.colab-lifecycle-test.job-result */
type JobResult = Effect.Success<Answer>;

type FallbackNotice = Parameters<RoutingSettings["Service"]["onFallback"]>[0];

/** @hime5 kiridashi.colab.test.script-mode */
const SCRIPT_MODE = 0o755;

/** @hime5 kiridashi.colab.test.worker-script */
const WORKER_SCRIPT = `#!/bin/sh\necho '{"type":"result","payload":{"where":"local"}}'\n`;

/** @hime5 kiridashi.colab.test.request */
const request: Parameters<StageExecution["execute"]>[0] = {
  stage: "separate",
  chunkKey: "0",
  manifestJson: {
    audioFlacPath: inputReference("audio.flac"),
    outputChunkFlacPath: outputReference("vocals.flac"),
  },
  inputFiles: [],
  expectedOutputs: ["vocals.flac"],
};

/** @hime5 kiridashi.colab.test.notices */
const notices = MutableList.make<FallbackNotice>();

afterEach(() => {
  MutableList.clear(notices);
});

/** @hime5 kiridashi.colab.test.routing */
const ROUTING: typeof AppRouting.Type = {
  routing: { separate: "colab", transcribe: "colab", embed: "colab", vlm: "colab" },
  colabGpuPreference: "A100",
  autoFallbackToLocal: true,
};

/** @hime5 kiridashi.colab.test.tokens */
const TOKENS = {
  accessToken: Redacted.make("obviously-fake"),
  refreshToken: Redacted.make("obviously-fake"),
  expiresAt: Date.parse("2999-01-01T00:00:00Z"),
};

/** @hime5 kiridashi.colab.test.client */
const CLIENT = Option.some({
  clientId: "client",
  clientSecret: Redacted.make("obviously-fake"),
});

/** @hime5 kiridashi.colab.test.worker */
const WORKER = Effect.succeedSome({
  archiveUrl: "https://example.com/worker.tar.gz",
  sha256: "00",
});

/** @hime5 kiridashi.colab.test.vault */
const VAULT = { load: Effect.succeedSome(TOKENS), save: (): Effect.Effect<void> => Effect.void };

/** @hime5 kiridashi.colab.test.preferred-gpu */
const PREFERRED_GPU = Effect.succeed("A100" as const);

/** @hime5 kiridashi.colab.test.platform */
const platform = Layer.mergeAll(
  nodeServices,
  FetchHttpClient.layer,
  layerWebSocketConstructor,
  SecureRandom.layerWebCrypto,
  Digest.layerWebCrypto,
);

/** @hime5 kiridashi.colab.test.local-machine */
const localMachine = Layer.effectContext(
  Effect.gen(function* localMachine_() {
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();
    const count = yield* Ref.make(ZERO);
    const path = `${directory}/worker`;
    yield* fs.writeFileString(path, WORKER_SCRIPT, { mode: SCRIPT_MODE });
    const newPath = pipe(
      Ref.updateAndGet(count, (used) => used + ONE),
      Effect.map((used) => `${directory}/${String(used)}.part`),
    );
    return Context.make(WorkerBinary, { path, modelDirectory: directory }).pipe(
      Context.add(StagingArea, { newPath }),
    );
  }),
);

/** @hime5 kiridashi.colab.test.settings */
const settings = Layer.mergeAll(
  Layer.succeed(RoutingSettings, {
    current: Effect.succeed(ROUTING),
    onFallback: (notice) =>
      Effect.sync(() => {
        MutableList.append(notices, notice);
      }),
  }),
  Layer.succeed(TokenVault, VAULT),
  Layer.succeed(ColabOAuthClient, CLIENT),
  Layer.succeed(ColabSettings, { worker: WORKER, preferredGpu: PREFERRED_GPU }),
  localMachine,
);

/** @hime5 kiridashi.colab.test.backends */
const backends = Layer.merge(ColabRestExecutor, LocalSubprocessExecutor);

/** @hime5 kiridashi.colab.test.executors */
const executors = StageRouter.pipe(
  Layer.provideMerge(backends),
  Layer.provide(settings),
  Layer.provideMerge(platform),
);

const ignoreProgress = (): Effect.Effect<void> => Effect.void;

const whereItRan = Schema.decodeUnknownEffect(Schema.Struct({ where: Schema.String }));

const runTwice = ({
  execute,
}: StageExecution): Effect.Effect<readonly [JobResult, JobResult], Effect.Error<Answer>> => {
  const run = execute(request, ignoreProgress);
  return Effect.all([run, run], { concurrency: 1 });
};

/** @hime5 kiridashi.colab.test.shown-length */
const SHOWN_LENGTH = 25;

const withoutRuntimeIds = (calls: MutableList.MutableList<string>): readonly string[] =>
  pipe(MutableList.toArray(calls), Arr.map(Str.takeLeft(SHOWN_LENGTH)));

layer(executors)("a stage on Colab", (it) => {
  it.effect("runs on one managed runtime that is destroyed when its scope ends", () =>
    Effect.gen(function* remoteStage() {
      const { calls } = yield* fakeColab({});
      const executor = yield* StageExecutor;
      const { withSession } = yield* ColabExecutor;
      const { readFileString } = yield* FileSystem.FileSystem;
      const [first, second] = yield* withSession(runTwice(executor));

      expect(MutableList.toArray(notices)).toStrictEqual([]);

      const { where } = yield* whereItRan(second.resultJson);
      const vocals = yield* readFileString(first.outputTempPaths["vocals.flac"] ?? "");

      expect([first.executedBackend, where, vocals]).toStrictEqual(["colab", "colab", "vocals"]);
      expect(withoutRuntimeIds(calls)).toStrictEqual(["create", "delete kiridashi-managed-"]);
    }).pipe(whileTimePasses),
  );

  it.effect("is destroyed when it is lost, and the chunk finishes locally", () =>
    Effect.gen(function* lostRuntime() {
      const { calls } = yield* fakeColab({ isStageLost: true });
      const { execute } = yield* StageExecutor;
      const { withSession } = yield* ColabExecutor;
      const { executedBackend, resultJson } = yield* withSession(execute(request, ignoreProgress));
      const { where } = yield* whereItRan(resultJson);
      const fallbacks = pipe(
        MutableList.toArray(notices),
        Arr.map(({ stage }) => stage),
      );

      expect([executedBackend, where]).toStrictEqual(["local", "local"]);
      expect(fallbacks).toStrictEqual(["separate"]);
      expect(withoutRuntimeIds(calls)).toStrictEqual(["create", "delete kiridashi-managed-"]);
    }).pipe(whileTimePasses),
  );
});

layer(executors)("the limits around Colab", (it) => {
  it.effect("inputs over the upload limit are refused before anything is sent", () =>
    Effect.gen(function* refusedUpload() {
      const { calls } = yield* fakeColab({});
      const { execute } = yield* StageExecutor;
      const movie = {
        logicalName: "source.mp4",
        localPath: "/nowhere/source.mp4",
        byteLength: MAX_REMOTE_UPLOAD_BYTES + ONE,
      };
      const { reason, retryable } = yield* pipe(
        execute({ ...request, inputFiles: [movie] }, ignoreProgress),
        Effect.flip,
      );

      expect([reason, retryable]).toStrictEqual(["REMOTE_UPLOAD_LIMIT_EXCEEDED", false]);
      expect(MutableList.toArray(calls)).toStrictEqual([]);
    }),
  );

  it.effect("the sweep deletes only managed runtimes that no stage holds", () =>
    Effect.gen(function* sweep() {
      const existing = ["kiridashi-managed-orphan", "someone-elses", "managed-x"];
      const { calls } = yield* fakeColab({ existing });
      const { sweepOrphans } = yield* ColabExecutor;
      yield* sweepOrphans;

      expect(MutableList.toArray(calls)).toStrictEqual(["delete kiridashi-managed-orphan"]);
    }),
  );
});

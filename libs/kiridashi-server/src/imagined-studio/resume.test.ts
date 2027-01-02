import { layer as NodeServicesLive } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import { Context, Effect, FileSystem, Layer, pipe } from "effect";
import { array, assert, property, boolean, constantFrom, integer, record } from "fast-check";

import { finishedChunks } from "./finished-chunks.ts";
import { MOVIE } from "./imagined-movie.ts";
import { imaginedStorage, putMovie } from "./imagined-storage.ts";
import { ledgerDump } from "./ledger-dump.ts";
import { playSession } from "./play-session.ts";
import type { SessionPlan } from "./play-session.ts";

/** @hime5 kiridashi.pipeline.test.never */
const NEVER = -1;

/** @hime5 kiridashi.pipeline.test.last-crash-step */
const LAST_CRASH_STEP = 250;

/** @hime5 kiridashi.pipeline.test.crash-runs */
const CRASH_RUNS = 4;

/** @hime5 kiridashi.pipeline.test.most-crashes */
const MOST_CRASHES = 3;

/** @hime5 kiridashi.pipeline.test.step */
const step = integer({ min: 1, max: LAST_CRASH_STEP });

/** @hime5 kiridashi.pipeline.test.backend */
const backend = constantFrom("local" as const, "colab" as const);

/** @hime5 kiridashi.pipeline.test.crash */
const crash = record({
  crashAt: step,
  isWorkLost: boolean(),
  switchAt: step,
  routing: record({ separate: backend, transcribe: backend, embed: backend, vlm: backend }),
});

/** @hime5 kiridashi.pipeline.test.crashes */
const crashesList = array(crash, { minLength: 1, maxLength: MOST_CRASHES });

/** @hime5 kiridashi.pipeline.test.uninterrupted */
const UNINTERRUPTED: SessionPlan = {
  crashAt: NEVER,
  isWorkLost: false,
  switchAt: NEVER,
  routing: { separate: "local", transcribe: "local", embed: "local", vlm: "local" },
};

const sessionIn = Effect.fn(function* sessionIn(root: string, plan: SessionPlan) {
  const before = yield* finishedChunks;
  yield* playSession(root, plan);
  const after = yield* finishedChunks;

  expect(after).toMatchObject(before);
});

const playedOut = Effect.fn(function* playedOut(crashes: readonly SessionPlan[]) {
  const fs = yield* FileSystem.FileSystem;
  const root = yield* fs.makeTempDirectoryScoped();
  const play = Effect.gen(function* play_() {
    yield* putMovie(MOVIE.sourcePath);
    yield* Effect.forEach([...crashes, UNINTERRUPTED], (plan) => sessionIn(root, plan), {
      concurrency: 1,
      discard: true,
    });
    return yield* ledgerDump;
  });
  const dump = yield* pipe(
    imaginedStorage(root),
    Effect.flatMap((context) => Effect.provide(play, context)),
    Effect.scoped,
  );
  const leftovers = yield* fs.readDirectory(`${root}/blobs/.tmp`);
  return { dump, leftovers };
});

class Baseline extends Context.Service<Baseline, Effect.Success<ReturnType<typeof playedOut>>>()(
  "@kiridashi/server/imagined-studio/resume.test/Baseline",
) {}

/** @hime5 kiridashi.pipeline.test.baseline-timeout */
const BASELINE_TIMEOUT = "1 minute";

/** @hime5 kiridashi.pipeline.test.uninterrupted-layer */
const Uninterrupted = pipe(
  Layer.effect(Baseline, playedOut([])),
  Layer.provideMerge(NodeServicesLive),
);

layer(Uninterrupted, { excludeTestServices: true, timeout: BASELINE_TIMEOUT })("再開", (it) => {
  it.effect(
    "どこで何度落ちて実行先が替わっても、終わったチャンクをやり直さずに同じ台帳へ着く",
    Effect.fn(function* resumesAfterCrashes() {
      const expected = yield* Baseline;
      const context = yield* Effect.context<Effect.Services<ReturnType<typeof playedOut>>>();
      const resumes = property(crashesList, (crashes) =>
        pipe(
          Effect.gen(function* resumes_() {
            const ending = yield* playedOut(crashes);

            expect(ending).toStrictEqual({ dump: expected.dump, leftovers: [] });
          }),
          Effect.scoped,
          Effect.runPromiseWith(context),
        ),
      );
      yield* Effect.promise(() => assert(resumes, { numRuns: CRASH_RUNS }));
    }),
    { timeout: 180_000 },
  );
});

import type { StageExecutor } from "@kiridashi/executor";
import { ColabExecutor, LocalExecutor, StagingArea } from "@kiridashi/executor";
import { EmbedManifest, TranscribeManifest, VlmManifest } from "@kiridashi/studio-schema";
import type { BackendKind } from "@kiridashi/studio-schema";
import {
  Array as Arr,
  Effect,
  FileSystem,
  Layer,
  Match,
  Option,
  Record as Rec,
  Schema,
  pipe,
} from "effect";
import type { PlatformError } from "effect";
import { Base64 } from "effect/encoding";

import { VOICE_COUNT, voiceOfSpan } from "./imagined-movie.ts";
import { StepGate } from "./step-gate.ts";

type Execute = StageExecutor["Service"]["execute"];

type Request = Parameters<Execute>[0];

const voiceOf = (speaker: number): string => {
  const voice = Float32Array.from(Arr.makeBy(VOICE_COUNT, (axis) => Number(axis === speaker)));
  return Base64.encode(new Uint8Array(voice.buffer));
};

const transcribe = Effect.fn(function* transcribe({ manifestJson }: Request) {
  const given = yield* Schema.decodeUnknownEffect(TranscribeManifest)(manifestJson);
  const islands = pipe(
    Option.liftPredicate(given, (manifest) => manifest.mode === "asr_islands"),
    Option.match({ onNone: () => [], onSome: (manifest) => manifest.islands }),
  );
  return {
    segments: pipe(
      islands,
      Arr.map(({ startMs, endMs }) => {
        const text = `声${String(voiceOfSpan({ startMs, endMs }))}のセリフ`;
        return {
          startMs,
          endMs,
          rawTranscript: text,
          words: [{ word: text, startMs, endMs, probability: 1 }],
        };
      }),
    ),
  };
});

const embed = Effect.fn(function* embed({ manifestJson }: Request) {
  const { items } = yield* Schema.decodeUnknownEffect(EmbedManifest)(manifestJson);
  return {
    embeddingDim: VOICE_COUNT,
    items: pipe(
      items,
      Arr.map(({ utteranceId, startMs, endMs }) => ({
        utteranceId,
        isOverlapped: false,
        embeddingF32Base64: voiceOf(voiceOfSpan({ startMs, endMs })),
      })),
    ),
  };
});

const observe = Effect.fn(function* observe({ manifestJson }: Request) {
  const { items } = yield* Schema.decodeUnknownEffect(VlmManifest)(manifestJson);
  const observation = {
    nameplateOcr: Option.getOrNull(Option.none()),
    subtitleOcr: "字幕",
    hasLipMotion: true,
    activeSpeakerVisual: Option.getOrNull(Option.none()),
    sceneCutChangedMidUtterance: false,
    matchedAvatarCharacterId: Option.getOrNull(Option.none()),
  };
  return {
    observations: pipe(
      items,
      Arr.map(({ utteranceId }) => ({ utteranceId, observation })),
    ),
  };
});

const answerTo = (request: Request): Effect.Effect<unknown, Schema.SchemaError> =>
  pipe(
    Match.value(request.stage),
    Match.when("separate", () => Effect.succeed({ outputFlacPath: "vocals", sampleCount: 1 })),
    Match.when("transcribe", () => transcribe(request)),
    Match.when("embed", () => embed(request)),
    Match.when("vlm", () => observe(request)),
    Match.exhaustive,
  );

const writeOutputs = Effect.fn(function* writeOutputs({ expectedOutputs, chunkKey }: Request) {
  const { newPath } = yield* StagingArea;
  const fs = yield* FileSystem.FileSystem;
  const write = (
    name: string,
  ): Effect.Effect<readonly [string, string], PlatformError.PlatformError> =>
    Effect.gen(function* write_() {
      const path = yield* newPath;
      yield* fs.writeFileString(path, `${name} ${chunkKey}`);
      return [name, path] as const;
    });
  return yield* Effect.forEach(expectedOutputs, write, { concurrency: 1 });
});

const executeAs = Effect.fn(function* executeAs(backend: typeof BackendKind.Type) {
  const { around } = yield* StepGate;
  const context = yield* Effect.context<FileSystem.FileSystem | StagingArea>();
  const execute: Execute = (request) =>
    pipe(
      Effect.gen(function* execute_() {
        const resultJson = yield* answerTo(request);
        const outputs = yield* writeOutputs(request);
        return {
          executedBackend: backend,
          resultJson,
          outputTempPaths: Rec.fromEntries(outputs),
        };
      }),
      Effect.orDie,
      Effect.provide(context),
      around,
    );
  return execute;
});

/** @hime5 kiridashi.testing.imagined-local */
const ImaginedLocal = Layer.effect(
  LocalExecutor,
  Effect.gen(function* ImaginedLocal_() {
    const execute = yield* executeAs("local");
    return { execute };
  }),
);

const sameUse: ColabExecutor["Service"]["withSession"] = (use) => use;

/** @hime5 kiridashi.testing.imagined-colab */
const ImaginedColab = Layer.effect(
  ColabExecutor,
  Effect.gen(function* ImaginedColab_() {
    const execute = yield* executeAs("colab");
    return { execute, withSession: sameUse, sweepOrphans: Effect.void };
  }),
);

/**
 * @hime5 kiridashi.testing.imagined-executors
 * @stability unstable
 */
export const ImaginedExecutors = Layer.mergeAll(ImaginedLocal, ImaginedColab);

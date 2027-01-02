import { workerFailed } from "@kiridashi/executor";
import {
  ProbeManifest,
  SeparateManifest,
  SliceManifest,
  SliceVideoManifest,
  ONE,
} from "@kiridashi/studio-schema";
import { Array as Arr, Effect, FileSystem, Layer, Path, Schema, pipe } from "effect";
import type { PlatformError } from "effect";

import { LocalWorker, MediaTools } from "#/pipeline/index.ts";
import type { WorkerJob } from "#/pipeline/index.ts";

import { ISLANDS, SCENE_RANGES, probed } from "./imagined-movie.ts";
import { StepGate } from "./step-gate.ts";
import { StudioSet } from "./studio-set.ts";

const write = Effect.fn(function* write(path: string, text: string) {
  const fs = yield* FileSystem.FileSystem;
  yield* fs.writeFileString(path, text);
});

const probe = Effect.fn(function* probe(manifest: unknown) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { workDir } = yield* Schema.decodeUnknownEffect(ProbeManifest)(manifest);
  yield* fs.makeDirectory(workDir, { recursive: true });
  const audioFlacPath = path.join(workDir, "audio.flac");
  yield* write(audioFlacPath, "audio");
  const scenes = yield* Effect.forEach(
    SCENE_RANGES,
    (range) => {
      const proxyMp4Path = path.join(workDir, `${String(range.sceneIndex)}.mp4`);
      return pipe(
        write(proxyMp4Path, `proxy ${String(range.sceneIndex)}`),
        Effect.as({ ...range, proxyMp4Path, proxyByteLength: ONE }),
      );
    },
    { concurrency: 1 },
  );
  return probed(audioFlacPath, scenes);
});

const merge = Effect.fn(function* merge(manifest: unknown) {
  const fs = yield* FileSystem.FileSystem;
  const given = yield* Schema.decodeUnknownEffect(SeparateManifest)(manifest);
  if (given.mode === "chunk") {
    return yield* workerFailed("chunk は実行層の仕事");
  }
  const parts = yield* Effect.forEach(
    given.orderedChunkFlacPaths,
    (part) => fs.readFileString(part),
    { concurrency: 1 },
  );
  yield* write(given.outputVocalsFlacPath, Arr.join(parts, "\n"));
  return { outputFlacPath: given.outputVocalsFlacPath, sampleCount: ONE };
});

const slice = Effect.fn(function* slice(manifest: unknown) {
  const fs = yield* FileSystem.FileSystem;
  const { voiceOf } = yield* StudioSet;
  const { items } = yield* Schema.decodeUnknownEffect(SliceManifest)(manifest);
  yield* Effect.forEach(
    items,
    ({ clampedStartMs, clampedEndMs, thumbAtMs, outputVocalWavPath, outputThumbWebpPath }) => {
      const voice = voiceOf(`${String(clampedStartMs)}-${String(clampedEndMs)}`);
      return Effect.all(
        [
          fs.writeFile(outputVocalWavPath ?? "", voice),
          write(outputThumbWebpPath ?? "", String(thumbAtMs)),
        ],
        { concurrency: 1 },
      );
    },
    { concurrency: 1, discard: true },
  );
  return {
    slicedUtteranceIds: pipe(
      items,
      Arr.map(({ utteranceId }) => utteranceId),
    ),
  };
});

const sliceVideo = Effect.fn(function* sliceVideo(manifest: unknown) {
  const { outputClipMp4Path, clampedStartMs, clampedEndMs } =
    yield* Schema.decodeUnknownEffect(SliceVideoManifest)(manifest);
  yield* write(outputClipMp4Path, `clip ${String(clampedStartMs)}-${String(clampedEndMs)}`);
  return { outputClipMp4Path, byteLength: ONE };
});

/** @hime5 kiridashi.testing.subcommand */
type Subcommand = (
  manifest: unknown,
) => Effect.Effect<
  unknown,
  PlatformError.PlatformError | Schema.SchemaError | ReturnType<typeof workerFailed>,
  FileSystem.FileSystem | Path.Path
>;

/** @hime5 kiridashi.testing.subcommands */
const SUBCOMMANDS: Readonly<Record<WorkerJob["subcommand"], Subcommand>> = {
  probe,
  separate: merge,
  transcribe: Effect.fn(function* transcribe() {
    yield* Effect.void;
    return { islands: ISLANDS };
  }),
  slice,
  "slice-video": sliceVideo,
};

/**
 * @hime5 kiridashi.testing.imagined-worker
 * @stability unstable
 */
export const ImaginedWorker = Layer.effect(
  LocalWorker,
  Effect.gen(function* ImaginedWorker_() {
    const { around } = yield* StepGate;
    const context = yield* Effect.context<FileSystem.FileSystem | Path.Path>();
    const run: LocalWorker["Service"]["run"] = ({ subcommand, manifest }) =>
      pipe(
        SUBCOMMANDS[subcommand](manifest),
        Effect.mapError(({ message }) => workerFailed(message)),
        Effect.provide(context),
        around,
      );
    return { run };
  }),
);

/**
 * @hime5 kiridashi.testing.imagined-tools
 * @stability unstable
 */
export const ImaginedTools = Layer.effect(
  MediaTools,
  Effect.gen(function* ImaginedTools_() {
    const { around } = yield* StepGate;
    const context = yield* Effect.context<FileSystem.FileSystem>();
    const writing = (path: string, text: string): Effect.Effect<void> =>
      pipe(write(path, text), Effect.orDie, Effect.provide(context), around);
    const cutFlac: MediaTools["Service"]["cutFlac"] = ({ startMs, endMs, target }) =>
      writing(target, `${String(startMs)}-${String(endMs)}`);
    const tileAvatars: MediaTools["Service"]["tileAvatars"] = ({ target }) =>
      writing(target, "tile");
    return { cutFlac, tileAvatars };
  }),
);

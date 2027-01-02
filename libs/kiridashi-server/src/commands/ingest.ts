import { ProbeResult, VideoId, ZERO } from "@kiridashi/studio-schema";
import { Effect, FileSystem, Option, Path, pipe } from "effect";

import {
  atomically,
  findVideoByFingerprint,
  insertChunk,
  insertVideo,
  moveVideoSource,
  now,
} from "#/db/index.ts";
import { LedgerError } from "#/ledger-error.ts";
import { Orchestrator, runLocally } from "#/pipeline/index.ts";
import { BlobStore } from "#/storage/index.ts";
import { newUlid } from "#/ulid.ts";

const factsOf = Effect.fn(function* factsOf(videoId: typeof VideoId.Type, sourcePath: string) {
  const { root } = yield* BlobStore;
  return yield* runLocally(
    {
      subcommand: "probe",
      manifest: { videoId, sourcePath, workDir: root, targetSceneDurationMs: ZERO },
    },
    ProbeResult,
  );
});

const insertNew = Effect.fn(function* insertNew(
  videoId: typeof VideoId.Type,
  sourcePath: string,
  facts: typeof ProbeResult.Type,
) {
  const path = yield* Path.Path;
  const at = yield* now;
  const { contentFingerprint, durationMs, width, height, fpsNum, fpsDen } = facts;
  const { name } = path.parse(sourcePath);
  const video = {
    videoId,
    contentFingerprint,
    sourcePath,
    title: name,
    durationMs,
    width,
    height,
    fpsNum,
    fpsDen,
    stageStatus: "PROBING",
    lastError: Option.getOrNull(Option.none()),
    createdAt: at,
    updatedAt: at,
  } as const;
  yield* pipe(
    insertVideo(video),
    Effect.andThen(insertChunk(videoId, "PROBE", { chunkKey: "0", payload: {} })),
    atomically,
  );
  return videoId;
});

const movedVideo = Effect.fn(function* movedVideo(
  videoId: typeof VideoId.Type,
  sourcePath: string,
) {
  yield* moveVideoSource(videoId, sourcePath);
  return videoId;
});

const existingPath = Effect.fn(function* existingPath(givenPath: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const sourcePath = path.resolve(givenPath);
  const exists = yield* pipe(
    fs.exists(sourcePath),
    Effect.mapError(({ message }) => LedgerError.make({ message })),
  );
  if (!exists) {
    return yield* LedgerError.make({ message: `動画が見つからない: ${sourcePath}` });
  }
  return sourcePath;
});

/** @stability unstable */
export const ingest = Effect.fn(function* ingest(givenPath: string) {
  const orchestrator = yield* Orchestrator;
  const sourcePath = yield* existingPath(givenPath);
  const ulid = yield* newUlid;
  const newId = VideoId.make(`vid_${ulid}`);
  const facts = yield* factsOf(newId, sourcePath);
  const known = yield* findVideoByFingerprint(facts.contentFingerprint);
  const videoId = yield* pipe(
    known,
    Option.match({
      onNone: () => insertNew(newId, sourcePath, facts),
      onSome: (video) => movedVideo(video.videoId, sourcePath),
    }),
  );
  yield* orchestrator.start(videoId);
  return videoId;
});

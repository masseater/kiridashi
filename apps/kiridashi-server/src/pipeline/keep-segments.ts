import { TWO, UtteranceId } from "@kiridashi/studio-schema";
import type { SceneChunkRecord, TranscribedSegment } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { countUtterances, insertUtterance, listScenes } from "#/db/index.ts";
import { LedgerError } from "#/ledger-error.ts";
import { newUlid } from "#/ulid.ts";

import type { Video } from "./stage.ts";

type Segment = typeof TranscribedSegment.Type;

type Scene = typeof SceneChunkRecord.Type;

const sceneAt = (
  scenes: readonly Scene[],
  { startMs, endMs }: Segment,
): Effect.Effect<Scene, LedgerError> => {
  const middle = (startMs + endMs) / TWO;
  const scene = pipe(
    scenes,
    Arr.findFirst((candidate) => middle < candidate.endMs),
    Option.orElse(() => Arr.last(scenes)),
  );
  return Effect.fromOption(scene, () =>
    LedgerError.make({ message: "シーンの無い動画に発話があった" }),
  );
};

/** @stability unstable */
export const keepSegments = Effect.fn(function* keepSegments(
  { videoId }: Video,
  segments: readonly Segment[],
) {
  const scenes = yield* listScenes(videoId);
  const firstIndex = yield* countUtterances(videoId);
  const keep = Effect.fn(function* keep(segment: Segment, index: number) {
    const { startMs, endMs, rawTranscript, words } = segment;
    const ulid = yield* newUlid;
    const { sceneId } = yield* sceneAt(scenes, segment);
    yield* insertUtterance({
      utteranceId: UtteranceId.make(`utt_${ulid}`),
      videoId,
      sceneId,
      utteranceIndex: firstIndex + index,
      startMs,
      endMs,
      clampedStartMs: startMs,
      clampedEndMs: endMs,
      rawTranscript,
      transcript: rawTranscript,
      wordsJson: words,
    });
  });
  yield* Effect.forEach(segments, (segment, index) => keep(segment, index), {
    concurrency: 1,
    discard: true,
  });
});

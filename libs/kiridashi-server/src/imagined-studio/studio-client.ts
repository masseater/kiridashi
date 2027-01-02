import { VideoLedger } from "@kiridashi/studio-schema";
import type { StudioCommand } from "@kiridashi/studio-schema";
import { Effect, Schema, pipe } from "effect";

import { FinishedStudio } from "./finished-studio.ts";
import { MOVIE } from "./imagined-movie.ts";

/**
 * @hime5 kiridashi.testing.read-ledger
 * @stability unstable
 */
export const readLedger = Effect.gen(function* readLedger() {
  const { get } = yield* FinishedStudio;
  const response = yield* get(`/api/videos/${MOVIE.videoId}/ledger`);
  const json = yield* Effect.promise(() => response.text());
  return yield* pipe(json, Schema.decodeEffect(Schema.fromJsonString(VideoLedger)));
});

/** @stability unstable */
export const send = Effect.fn(function* send(command: typeof StudioCommand.Type) {
  const { post } = yield* FinishedStudio;
  const { status } = yield* post("/api/commands", command);
  return status;
});

import { DroppedFile, LocatedFile } from "@kiridashi/studio-schema";
import { withHttpClient } from "@r_masseater/plover";
import { Effect, pipe } from "effect";
import { Command } from "effect/ui";

import { ApiFailed } from "./api-failed.ts";
import { answerOf, postJson } from "./call-api.ts";

/** @hime5 kiridashi-web.api.post-dropped */
const postDropped = postJson(DroppedFile, "/api/locate");

/** @stability experimental */
export class FindDropped extends Command.Service<FindDropped>()("kiridashi/FindDropped", {
  args: DroppedFile.fields,
  success: LocatedFile,
  error: ApiFailed,
}) {}

/**
 * @hime5 kiridashi-web.api.find-dropped-live
 * @stability experimental
 */
export const findDroppedLive = FindDropped.toLayer(
  withHttpClient((dropped: typeof DroppedFile.Type) =>
    pipe(postDropped(dropped), Effect.flatMap(answerOf(LocatedFile))),
  ),
);

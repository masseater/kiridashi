import { StudioCommand, VideoId } from "@kiridashi/studio-schema";
import { withHttpClient } from "@r_masseater/plover";
import { Effect, Option, Schema, pipe } from "effect";
import { Command } from "effect/ui";

import { applyToLedger, applyToOverview } from "#/lines/index.ts";

import { ApiFailed } from "./api-failed.ts";
import { postJson } from "./call-api.ts";
import { GetLedger } from "./get-ledger.ts";
import { GetOverview } from "./get-overview.ts";

/** @hime5 kiridashi-web.api.post-command */
const postCommand = postJson(StudioCommand, "/api/commands");

/** @hime5 kiridashi-web.api.sent-command */
type SentCommand = Readonly<{
  command: typeof StudioCommand.Type;
  videoId: Option.Option<typeof VideoId.Type>;
}>;

/** @stability experimental */
export class SendCommand extends Command.Service<SendCommand>()("kiridashi/SendCommand", {
  args: { command: StudioCommand, videoId: Schema.Option(VideoId) },
  error: ApiFailed,
  mode: "queue",
  optimistic: ({ command, videoId }) => [
    GetOverview.patch({}, applyToOverview(command)),
    ...pipe(
      videoId,
      Option.map((id) => GetLedger.patch({ videoId: id }, applyToLedger(command))),
      Option.toArray,
    ),
  ],
  invalidates: ({ videoId }) => [
    GetOverview.entry({}),
    ...pipe(
      videoId,
      Option.map((id) => GetLedger.entry({ videoId: id })),
      Option.toArray,
    ),
  ],
}) {}

/**
 * @hime5 kiridashi-web.api.send-command-live
 * @stability experimental
 */
export const sendCommandLive = SendCommand.toLayer(
  withHttpClient(({ command }: SentCommand) => pipe(postCommand(command), Effect.asVoid)),
);

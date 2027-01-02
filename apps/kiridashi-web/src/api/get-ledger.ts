import { VideoId, VideoLedger } from "@kiridashi/studio-schema";
import { withHttpClient } from "@r_masseater/plover";
import { Query } from "effect/ui";

import { ApiFailed } from "./api-failed.ts";
import { readJson } from "./call-api.ts";

/** @stability experimental */
export const ledgerKey = (videoId: string): string => `ledger/${videoId}`;

/** @hime5 kiridashi-web.api.ledger-args */
type LedgerArgs = Readonly<{ videoId: typeof VideoId.Type }>;

/** @stability experimental */
export class GetLedger extends Query.Service<GetLedger>()("kiridashi/GetLedger", {
  args: { videoId: VideoId },
  success: VideoLedger,
  error: ApiFailed,
  staleTime: "1 hour",
  reactivityKeys: ({ videoId }) => [ledgerKey(videoId)],
  server: false,
}) {}

/**
 * @hime5 kiridashi-web.api.get-ledger-live
 * @stability experimental
 */
export const getLedgerLive = GetLedger.toLayer(
  withHttpClient(({ videoId }: LedgerArgs) =>
    readJson(VideoLedger, `/api/videos/${videoId}/ledger`),
  ),
);

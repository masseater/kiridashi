import { StudioOverview } from "@kiridashi/studio-schema";
import { withHttpClient } from "@r_masseater/plover";
import { Query } from "effect/ui";

import { ApiFailed } from "./api-failed.ts";
import { readJson } from "./call-api.ts";

/** @hime5 kiridashi-web.api.overview-key */
export const OVERVIEW_KEY = "overview";

/** @stability experimental */
export class GetOverview extends Query.Service<GetOverview>()("kiridashi/GetOverview", {
  success: StudioOverview,
  error: ApiFailed,
  staleTime: "1 hour",
  reactivityKeys: () => [OVERVIEW_KEY],
  server: false,
}) {}

/**
 * @hime5 kiridashi-web.api.get-overview-live
 * @stability experimental
 */
export const getOverviewLive = GetOverview.toLayer(
  withHttpClient(() => readJson(StudioOverview, "/api/overview")),
);

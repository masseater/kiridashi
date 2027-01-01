import { Layer, pipe } from "effect";
import { FetchHttpClient } from "effect/http";
import { Reactivity } from "effect/reactivity";

import { findDroppedLive } from "./find-dropped.ts";
import { getLedgerLive } from "./get-ledger.ts";
import { getOverviewLive } from "./get-overview.ts";
import { saveZipLive } from "./save-zip.ts";
import { sendCommandLive } from "./send-command.ts";

/**
 * @hime5 kiridashi-web.api.api-layer
 * @stability experimental
 */
export const ApiLayer = pipe(
  Layer.mergeAll(findDroppedLive, getLedgerLive, getOverviewLive, saveZipLive, sendCommandLive),
  Layer.provideMerge(FetchHttpClient.layer),
  Layer.provideMerge(Reactivity.layer),
);

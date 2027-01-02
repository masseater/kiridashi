import { Layer } from "effect";
import { HttpRouter } from "effect/http";

import { answering } from "./answering.ts";
import { ColabRoutes } from "./colab-routes.ts";
import { exportZip } from "./export-handler.ts";
import { exportOne } from "./export-one.ts";
import { LocalOnly } from "./local-only.ts";
import { MediaRoutes } from "./media-routes.ts";
import { PageTelemetry } from "./page-telemetry.ts";
import { RpcRoutes } from "./rpc-routes.ts";

/**
 * @hime5 kiridashi.http.studio-routes
 * @stability unstable
 */
export const StudioRoutes = Layer.mergeAll(
  RpcRoutes,
  MediaRoutes,
  ColabRoutes,
  LocalOnly,
  PageTelemetry,
  HttpRouter.add("GET", "/api/utterances/:utteranceId/export", answering(exportOne)),
  HttpRouter.add("POST", "/api/export/zip", answering(exportZip)),
);

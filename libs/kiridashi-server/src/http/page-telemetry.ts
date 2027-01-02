import { Effect } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

/** @hime5 kiridashi.http.no-content */
const NO_CONTENT = 204;

/**
 * @hime5 kiridashi.http.page-telemetry
 * @stability unstable
 */
export const PageTelemetry = HttpRouter.add(
  "POST",
  "/_otlp/*",
  Effect.succeed(HttpServerResponse.empty({ status: NO_CONTENT })),
);

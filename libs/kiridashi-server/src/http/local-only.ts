import { Effect, Option, pipe } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

/** @hime5 kiridashi.http.forbidden */
const FORBIDDEN = 403;

/** @hime5 kiridashi.http.local-host */
const LOCAL_HOST = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/u;

const isAllowed = ({ headers }: HttpServerRequest.HttpServerRequest): boolean =>
  pipe(
    Option.fromNullishOr(headers["host"]),
    Option.filter((host) => LOCAL_HOST.test(host)),
    Option.exists((host) => (headers["origin"] ?? `http://${host}`) === `http://${host}`),
  );

/**
 * @hime5 kiridashi.http.local-only
 * @stability unstable
 */
export const LocalOnly = HttpRouter.middleware(
  (handler) =>
    Effect.gen(function* localOnly() {
      const request = yield* HttpServerRequest.HttpServerRequest;
      if (isAllowed(request)) {
        return yield* handler;
      }
      return HttpServerResponse.empty({ status: FORBIDDEN });
    }),
  { global: true },
);

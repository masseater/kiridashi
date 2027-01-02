import { Effect, pipe } from "effect";
import type { Scope } from "effect";
import { HttpEffect } from "effect/http";
import type { HttpServerRequest } from "effect/http";

import { studioApp } from "#/studio-pages.ts";

type AppServices = Exclude<
  Effect.Services<Effect.Success<typeof studioApp>>,
  HttpServerRequest.HttpServerRequest | Scope.Scope
>;

/**
 * @hime5 kiridashi.testing.studio-handler
 * @stability unstable
 */
export const studioHandler = Effect.gen(function* studioHandler() {
  const app = yield* studioApp;
  const context = yield* Effect.context<AppServices>();
  return pipe(app, HttpEffect.toWebHandlerWith(context));
});

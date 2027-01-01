import { Effect, FileSystem, Layer, pipe } from "effect";
import type { Scope } from "effect";
import { HttpEffect, HttpPlatform, HttpRouter, HttpStaticServer } from "effect/http";
import type { HttpServerRequest } from "effect/http";

import { LOOPBACK, MovieFolders, StudioOrigin, StudioRoutes, listen } from "#/http/index.ts";

import { movieFolders } from "./studio-config.ts";
import { StudioPlaces } from "./studio-server.ts";

/** @hime5 kiridashi.server.web-pages */
const WebPages = Layer.unwrap(
  Effect.gen(function* WebPages_() {
    const fs = yield* FileSystem.FileSystem;
    const { webRoot } = yield* StudioPlaces;
    const exists = yield* fs.exists(webRoot);
    if (exists) {
      return HttpStaticServer.layer({ root: webRoot, spa: true });
    }
    return Layer.empty;
  }),
);

/**
 * @hime5 kiridashi.server.studio-app
 * @stability unstable
 */
export const studioApp = pipe(Layer.mergeAll(StudioRoutes, WebPages), HttpRouter.toHttpEffect);

type AppServices = Exclude<
  Effect.Services<Effect.Success<typeof studioApp>>,
  HttpServerRequest.HttpServerRequest | Scope.Scope
>;

/** @hime5 kiridashi.server.origin */
const Origin = Layer.effect(
  StudioOrigin,
  pipe(
    StudioPlaces,
    Effect.map(({ port }) => `http://${LOOPBACK}:${String(port)}`),
  ),
);

/** @hime5 kiridashi.server.page-services */
const PageServices = Layer.mergeAll(
  Origin,
  Layer.effect(MovieFolders, movieFolders),
  HttpPlatform.layer,
);

/** @hime5 kiridashi.server.served-pages */
const ServedPages = Layer.effectDiscard(
  Effect.gen(function* ServedPages_() {
    const { port } = yield* StudioPlaces;
    const app = yield* studioApp;
    const context = yield* Effect.context<AppServices>();
    const handler = pipe(app, HttpEffect.toWebHandlerWith(context));
    yield* listen(port, (request) => handler(request));
  }),
);

/**
 * @hime5 kiridashi.server.studio-pages
 * @stability unstable
 */
export const StudioPages = pipe(ServedPages, Layer.provide(PageServices));

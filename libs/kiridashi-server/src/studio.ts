import { Effect, Layer, pipe } from "effect";

import { recover, sweepOrphansForever } from "#/pipeline/index.ts";

import { StudioPages } from "./studio-pages.ts";
import { StudioLive } from "./studio-server.ts";

/** @hime5 kiridashi.server.background */
const Background = pipe(
  recover,
  Effect.andThen(sweepOrphansForever),
  Effect.forkScoped,
  Layer.effectDiscard,
);

/**
 * @hime5 kiridashi.server.studio
 * @stability unstable
 */
export const Studio = pipe(Layer.mergeAll(StudioPages, Background), Layer.provide(StudioLive));

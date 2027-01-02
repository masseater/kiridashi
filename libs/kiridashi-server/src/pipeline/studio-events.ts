import type { PipelineSseEvent } from "@kiridashi/studio-schema";
import { Context, Effect, Layer, PubSub, Stream, pipe } from "effect";

export type StudioEvent = typeof PipelineSseEvent.Type;

/** @hime5 kiridashi.pipeline.event-backlog */
const EVENT_BACKLOG = 256;

export class StudioEvents extends Context.Service<
  StudioEvents,
  {
    readonly publish: (event: StudioEvent) => Effect.Effect<void>;
    readonly all: Stream.Stream<StudioEvent>;
  }
>()("@kiridashi/server/pipeline/studio-events/StudioEvents") {}

/** @hime5 kiridashi.pipeline.studio-events-layer */
export const StudioEventsLive = Layer.effect(
  StudioEvents,
  Effect.gen(function* StudioEventsLive() {
    const hub = yield* PubSub.sliding<StudioEvent>(EVENT_BACKLOG);
    return {
      publish: (event: StudioEvent): Effect.Effect<void> =>
        pipe(PubSub.publish(hub, event), Effect.asVoid),
      all: Stream.fromPubSub(hub),
    };
  }),
);

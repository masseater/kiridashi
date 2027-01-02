import { PipelineSseEvent } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Predicate, Queue, Schema, Stream, pipe } from "effect";
import { Reactivity } from "effect/reactivity";

import { ledgerKey } from "./get-ledger.ts";
import { OVERVIEW_KEY } from "./get-overview.ts";

type PipelineEvent = typeof PipelineSseEvent.Type;

export type Fallback = Extract<PipelineEvent, { readonly _tag: "BackendFallbackTriggered" }>;

/** @hime5 kiridashi-web.api.events-url */
const EVENTS_URL = "/api/events";

/** @hime5 kiridashi-web.api.batch-size */
const BATCH_SIZE = 512;

/** @hime5 kiridashi-web.api.batch-window */
const BATCH_WINDOW = "200 millis";

/** @hime5 kiridashi-web.api.decode-event */
const decodeEvent = pipe(PipelineSseEvent, Schema.fromJsonString, Schema.decodeUnknownOption);

/** @hime5 kiridashi-web.api.feed */
const feed = Stream.callback<PipelineEvent>((queue) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      const source = new EventSource(EVENTS_URL);
      source.addEventListener("message", ({ data }) => {
        pipe(
          decodeEvent(data),
          Option.map((event) => Queue.offerUnsafe(queue, event)),
        );
      });
      return source;
    }),
    (source) =>
      Effect.sync(() => {
        source.close();
      }),
  ),
);

const isMutation = (
  event: PipelineEvent,
): event is Extract<PipelineEvent, { readonly _tag: "LedgerMutated" }> =>
  pipe(event, Predicate.isTagged("LedgerMutated"));

const keyOf = (event: PipelineEvent): string => {
  if (isMutation(event)) {
    return ledgerKey(event.videoId);
  }
  return OVERVIEW_KEY;
};

const isFallback = (event: PipelineEvent): event is Fallback =>
  pipe(event, Predicate.isTagged("BackendFallbackTriggered"));

/**
 * @hime5 kiridashi-web.api.watch-pipeline
 * @stability experimental
 */
export const watchPipeline: Stream.Stream<Fallback, never, Reactivity.Reactivity> = pipe(
  feed,
  Stream.groupedWithin(BATCH_SIZE, BATCH_WINDOW),
  Stream.tap((events) =>
    Reactivity.invalidate(pipe(events, Arr.map(keyOf), Arr.append(OVERVIEW_KEY), Arr.dedupe)),
  ),
  Stream.flatMap((events) => pipe(events, Arr.filter(isFallback), Stream.fromIterable)),
);

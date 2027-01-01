import { settled } from "@r_masseater/plover";
import { Array as Arr, Option, Stream, pipe } from "effect";
import { Component, Subscription } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";

import { ApiLayer, GetLedger, GetOverview, watchPipeline } from "#/api/index.ts";
import {
  EMPTY_LEDGER,
  FRESH,
  StudioMessage,
  StudioModel,
  decide,
  videoIdOf,
} from "#/studio/index.ts";
import type { Studio } from "#/studio/index.ts";

import { frameOf } from "./draw-frame.ts";
import { commandOf } from "./run-errand.ts";
import { SHORTCUTS } from "./shortcuts.ts";

/** @hime5 kiridashi-web.page.follow-pipeline */
const followPipeline = Subscription.make(
  "FollowPipeline",
  pipe(
    watchPipeline,
    Stream.map(({ stage }) => StudioMessage.FellBack({ stage })),
  ),
);

/** @hime5 kiridashi-web.page.bare-page */
const BarePage = Html.component({
  name: "StudioPage",
  model: StudioModel,
  message: StudioMessage,
  queries: {
    overview: { query: GetOverview, args: () => ({}) },
    ledger: {
      query: GetLedger,
      args: ({ model, queries }) =>
        pipe(
          videoIdOf({ model, overview: settled(queries.overview) }),
          Option.map((videoId) => ({ videoId })),
          Option.getOrUndefined,
        ),
      onChange: () => StudioMessage.ReceivedLedger(),
    },
  },
}).make({
  init: () => FRESH,
  update: (step, message) => {
    const studio: Studio = {
      model: step.model,
      overview: settled(step.queries.overview),
      ledger: pipe(
        settled(step.queries.ledger),
        Option.getOrElse(() => EMPTY_LEDGER),
      ),
    };
    const { model, errands } = decide(message, studio);
    return step.set(model).run(
      ...pipe(
        errands,
        Arr.map((errand) => commandOf(errand, { ...studio, model })),
      ),
    );
  },
  subscriptions: () => [followPipeline, HtmlSubscription.shortcuts(SHORTCUTS)],
  view: (html, model) => {
    const ledger = pipe(
      settled(html.queries.ledger),
      Option.getOrElse(() => EMPTY_LEDGER),
    );
    const studio: Studio = { model, overview: settled(html.queries.overview), ledger };
    return frameOf(html, studio);
  },
});

/**
 * @hime5 kiridashi-web.page.studio-page
 * @stability experimental
 */
export const StudioPage = BarePage.pipe(Component.provide(ApiLayer, { server: false }));

import { Effect } from "effect";
import { Component, Mount } from "effect/ui";

const refuse: EventListener = (event) => {
  if (!(event.target instanceof HTMLInputElement)) {
    event.preventDefault();
  }
};

/**
 * @hime5 kiridashi-web.draw.hold-text
 * @stability experimental
 */
export const HoldText = Mount.make("HoldText", {}, (rows: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() => {
      rows.addEventListener("selectstart", refuse);
      return Component.noop;
    }),
    () =>
      Effect.sync(() => {
        rows.removeEventListener("selectstart", refuse);
      }),
  ),
);

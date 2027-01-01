import type { Scope } from "effect";
import type { HttpClient } from "effect/http";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { CastMember, Line } from "#/lines/index.ts";
import type { Message, Studio } from "#/studio/index.ts";

/**
 * @hime5 kiridashi-web.draw.kit
 * @stability experimental
 */
export type Kit = Html.H<Message>;

/**
 * @hime5 kiridashi-web.draw.drawn
 * @stability experimental
 */
export type Drawn = View.Content<Message, HttpClient.HttpClient | Scope.Scope>;

/** @stability experimental */
export const ariaOf = (isTrue: boolean): "false" | "true" => {
  if (isTrue) {
    return "true";
  }
  return "false";
};

/**
 * @hime5 kiridashi-web.draw.seen
 * @stability experimental
 */
export type Seen = Readonly<{
  html: Kit;
  studio: Studio;
  cast: readonly CastMember[];
  queue: readonly Line[];
}>;

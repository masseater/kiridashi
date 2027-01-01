import { Split, Stack, Sticky, Surface } from "@r_masseater/plover/ui";
import { Option, pipe } from "effect";

import { messages } from "#/messages.ts";
import { currentLine } from "#/studio/index.ts";

import { assign, facts } from "./draw-facts.ts";
import { Range } from "./draw-range.ts";
import { Screen } from "./draw-screen.ts";
import { Transport } from "./draw-transport.ts";
import { raw, words } from "./draw-words.ts";
import type { Drawn, Seen } from "./seen.ts";

/** @stability experimental */
export const Desk = (seen: Seen): readonly Drawn[] => {
  const { html, studio } = seen;
  return pipe(
    currentLine(studio),
    Option.map((line) => {
      const work = Stack(html.div, { gap: "sm" }).children(
        facts(seen, line),
        words(seen, line),
        ...raw(seen, line),
        Range(html, line),
        assign(seen, line),
        Transport(html, studio.model, line),
      );
      return Sticky(Surface(html.section, { padding: "sm" }))
        .attr("aria-label", messages.text("player"))
        .children(
          Split(html.div, { side: "start", width: "xl", gap: "md" }).children(
            Screen(html, studio.model, line),
            work,
          ),
        );
    }),
    Option.toArray,
  );
};

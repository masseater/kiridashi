import { TrackTreeDrag } from "@r_masseater/dorvelin/behaviors";
import { SidebarGroup, SidebarGroupLabel } from "@r_masseater/plover/ui";
import { Array as Arr, pipe } from "effect";
import { Mount } from "effect/ui";

import { messages } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";
import type { Message } from "#/studio/index.ts";

import { memberRow } from "./draw-member.ts";
import { HoldText } from "./hold-text.ts";
import type { Drawn, Seen } from "./seen.ts";

/** @hime5 kiridashi-web.draw.merge-by-drag */
const mergeByDrag = TrackTreeDrag({}).pipe(
  Mount.map(({ phase, id, target }): Message => {
    if (phase !== "end") {
      return StudioMessage.DroppedCharacter({ source: id, target: id });
    }
    return StudioMessage.DroppedCharacter({ source: id, target: target ?? id });
  }),
);

/** @stability experimental */
export const Cast = (seen: Seen): Drawn => {
  const { html, cast } = seen;
  const label = messages.text("cast");
  const members = pipe(
    cast,
    Arr.map((member) => memberRow(seen, member)),
  );
  const list = html.ul.attr("aria-label", label).onMount(mergeByDrag);
  return SidebarGroup(html.section).children(
    SidebarGroupLabel(html.div).children(label),
    html.div.onMount(HoldText()).children(list.children(...members)),
  );
};

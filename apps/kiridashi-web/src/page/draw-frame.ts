import { verbatim } from "@r_masseater/plover";
import {
  Button,
  Cluster,
  Heading,
  Main,
  SidebarFrame,
  SidebarGroups,
  SidebarInset,
  SidebarPanel,
  Surface,
  Text,
  sizeSidebar,
} from "@r_masseater/plover/ui";
import { Array as Arr, Effect, Option, pipe } from "effect";
import { Component, Mount } from "effect/ui";

import { Cast, Desk, FilterBar, Intake, Lines, MergeDialog, Movies, Places } from "#/draw/index.ts";
import type { Drawn, Kit, Seen } from "#/draw/index.ts";
import { castOf } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { ReadPrefs, StudioMessage, pinsOf, queueOf } from "#/studio/index.ts";
import type { Studio } from "#/studio/index.ts";

/** @hime5 kiridashi-web.page.sidebar-width */
const SIDEBAR_WIDTH = 352;

/** @hime5 kiridashi-web.page.widen */
const Widen = Mount.make("WidenSidebar", {}, (node: HTMLElement) =>
  Effect.sync(() => {
    sizeSidebar(node, SIDEBAR_WIDTH);
    return Component.noop;
  }),
);

const notice = ({ html, studio }: Seen): readonly Drawn[] =>
  pipe(
    studio.model.notice,
    Option.map((words) => {
      const text = Text(html.p, { size: "sm" }).attr("role", "alert").children(verbatim(words));
      const close = Button(html, {
        onPress: StudioMessage.DismissedNotice(),
        variant: "ghost",
        size: "sm",
      }).children(messages.text("dismiss"));
      return Surface(html.div, { tone: "warning", padding: "xs" }).children(
        Cluster(html.div, { justify: "between", nowrap: true }).children(text, close),
      );
    }),
    Option.toArray,
  );

const sidebar = (seen: Seen): Drawn => {
  const { html } = seen;
  const brand = Cluster(html.header, { padding: "sm" }).children(
    Heading(html, { level: 1, size: "lg" }).children(verbatim("kiridashi")),
  );
  return SidebarPanel(html.aside)
    .onMount(Widen())
    .children(
      brand,
      SidebarGroups(html.div).children(Intake(seen), Movies(seen), Cast(seen), ...Places(seen)),
    );
};

const listing = (seen: Seen): readonly Drawn[] =>
  pipe(
    [FilterBar(seen), Lines(seen)],
    Arr.filter(() => Arr.isReadonlyArrayNonEmpty(seen.studio.ledger.utterances)),
  );

/** @stability experimental */
export const frameOf = (html: Kit, studio: Studio): Drawn => {
  const cast = castOf(studio.ledger, pinsOf(studio));
  const seen: Seen = { html, studio, cast, queue: queueOf(studio) };
  const main = Main(html, { width: "full", gap: "sm", padding: "sm" }).children(
    ...notice(seen),
    ...Desk(seen),
    ...listing(seen),
  );
  const restored = ReadPrefs().pipe(Mount.map((prefs) => StudioMessage.RestoredPrefs(prefs)));
  return SidebarFrame(html.div, { collapsed: false })
    .onMount(restored)
    .children(sidebar(seen), SidebarInset(html.div).children(main), ...MergeDialog(seen));
};

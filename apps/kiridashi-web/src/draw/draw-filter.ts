import { EXPORT_FORMAT, ONE } from "@kiridashi/studio-schema";
import type { searchSelectEvents } from "@r_masseater/dorvelin";
import { valuesIn } from "@r_masseater/dorvelin";
import { verbatim } from "@r_masseater/plover";
import { Button, Cluster, Input, SearchSelect, Text, Toggle } from "@r_masseater/plover/ui";
import { Array as Arr, Match, Option, Predicate, pipe } from "effect";

import { isOpenFilter } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { FILTER_SWITCH, StudioMessage } from "#/studio/index.ts";
import type { Message, MessageOf, Text as Words } from "#/studio/index.ts";

import type { Drawn, Kit, Seen } from "./seen.ts";

type CastEvent = ReturnType<typeof searchSelectEvents>["Type"];

type Box = ReturnType<Kit["div"]["attr"]>;

/** @hime5 kiridashi-web.draw.cast-option */
type CastOption = Readonly<{ value: string; label: string }>;

/** @hime5 kiridashi-web.draw.cast-parts */
type CastParts = Readonly<{
  items: readonly CastOption[];
  item: (drawn: Readonly<{ element: Box; value: string }>) => Box;
  input: (element: ReturnType<Kit["input"]["attr"]>) => Drawn;
  list: (element: Kit["div"]) => Box;
  popup: (element: Kit["div"]) => Box;
  positioner: (element: Kit["div"]) => Box;
  trigger: (element: ReturnType<Kit["button"]["attr"]>) => ReturnType<Kit["button"]["attr"]>;
}>;

/** @hime5 kiridashi-web.draw.cast-options */
type CastOptions = Readonly<{
  props: Readonly<{
    items: readonly CastOption[];
    open: boolean;
    value: readonly string[];
    multiple: true;
    align: "start";
  }>;
  onEmit: (event: CastEvent) => Message;
  view: (parts: CastParts) => Drawn;
}>;

/** @hime5 kiridashi-web.draw.draw-select */
type DrawSelect = (html: Kit, options: CastOptions) => Drawn;

const isDrawSelect: Predicate.Refinement<unknown, DrawSelect> = (part): part is DrawSelect =>
  Predicate.isFunction(part);

/** @hime5 kiridashi-web.draw.cast-select */
const CastSelect = pipe(SearchSelect, Option.liftPredicate(isDrawSelect), Option.getOrThrow);

const chosenWords = (count: number): Words => {
  if (count >= ONE) {
    return messages.text("chosenCast", { count });
  }
  return messages.text("chooseCast");
};

const castSelect = ({ html, studio, cast }: Seen): Drawn => {
  const { filter, isCastOpen } = studio.model;
  return CastSelect(html, {
    props: {
      items: pipe(
        cast,
        Arr.map(({ character }) => ({ value: character.characterId, label: character.name })),
      ),
      open: isCastOpen,
      value: filter.characterIds,
      multiple: true,
      align: "start",
    },
    onEmit: (event) =>
      pipe(
        Match.value(event),
        Match.tag("Picked", ({ value }) =>
          StudioMessage.PickedCast({ characterIds: valuesIn(value) }),
        ),
        Match.tag("RequestedOpen", () => StudioMessage.OpenedCast({ isOpen: true })),
        Match.tag("RequestedClose", () => StudioMessage.OpenedCast({ isOpen: false })),
        Match.orElse(() => StudioMessage.OpenedCast({ isOpen: isCastOpen })),
      ),
    view: (parts) => {
      const options = pipe(
        parts.items,
        Arr.map(({ value, label }) =>
          parts
            .item({ element: html.div.attr("translate", "no"), value })
            .children(verbatim(label)),
        ),
      );
      const search = parts.input(html.input.attr("aria-label", messages.text("searchCast")));
      const list = parts.list(html.div).children(options);
      const popup = parts.popup(html.div).children(search, list);
      const trigger = parts
        .trigger(html.button.attr("aria-label", messages.text("cast")))
        .children(chosenWords(filter.characterIds.length));
      return html.div.children(trigger, parts.positioner(html.div).children(popup));
    },
  });
};

const filterToggle = (
  { html, studio }: Seen,
  key: MessageOf<"ToggledFilter">["key"],
  label: "hideOverlap" | "onlyUncertain" | "showDiscarded",
): Drawn =>
  Toggle(html, {
    props: { pressed: studio.model.filter[key] },
    onToggle: () => StudioMessage.ToggledFilter({ key }),
  }).children(messages.text(label));

const zipButtons = ({ html, studio, queue }: Seen): readonly Drawn[] => {
  if (studio.model.isSavingZip) {
    return [
      Text(html.span, { size: "sm", quiet: true })
        .attr("role", "status")
        .children(messages.text("saving")),
    ];
  }
  const disabled = Arr.isReadonlyArrayEmpty(queue);
  return [
    Button(html, {
      props: { disabled },
      onPress: StudioMessage.ClickedZip({ format: EXPORT_FORMAT.voice }),
      variant: "outline",
      size: "sm",
    }).children(messages.text("saveWav")),
    Button(html, {
      props: { disabled },
      onPress: StudioMessage.ClickedZip({ format: EXPORT_FORMAT.movie }),
      variant: "outline",
      size: "sm",
    }).children(messages.text("saveMp4")),
  ];
};

/** @stability experimental */
export const FilterBar = (seen: Seen): Drawn => {
  const { html, studio, queue } = seen;
  const search = Input(html, {
    label: messages.text("searchLines"),
    autocomplete: "off",
    kind: "search",
    value: studio.model.filter.search,
    placeholder: messages.text("searchLines"),
    onUpdate: (value) => StudioMessage.EditedSearch({ value }),
  });
  const clear = pipe(
    [
      Button(html, {
        onPress: StudioMessage.ClearedFilter(),
        variant: "ghost",
        size: "sm",
      }).children(messages.text("clearFilter")),
    ],
    Arr.filter(() => !isOpenFilter(studio.model.filter)),
  );
  const count = Text(html.output, { size: "sm", numeric: true }).children(
    messages.text("shownLines", {
      shown: queue.length,
      all: studio.ledger.utterances.length,
    }),
  );
  const switches = [
    filterToggle(seen, FILTER_SWITCH.overlap, "hideOverlap"),
    filterToggle(seen, FILTER_SWITCH.discarded, "showDiscarded"),
    filterToggle(seen, FILTER_SWITCH.uncertain, "onlyUncertain"),
  ];
  return Cluster(html.div, { gap: "sm", justify: "between" }).children(
    Cluster(html.div, { gap: "xs" }).children(castSelect(seen), search, ...switches, ...clear),
    Cluster(html.div, { gap: "xs" }).children(count, ...zipButtons(seen)),
  );
};

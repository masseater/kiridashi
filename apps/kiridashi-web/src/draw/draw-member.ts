import { verbatim } from "@r_masseater/plover";
import { Cluster, Series, Text, Toggle } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";

import type { CastMember } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";

import { face } from "./draw-face.ts";
import { nameOf, pinOf } from "./draw-name.ts";
import { voiceOf } from "./line-facts.ts";
import type { Drawn, Kit, Seen } from "./seen.ts";

const provisional = (html: Kit, { character }: CastMember): readonly Drawn[] =>
  pipe(
    [Text(html.span, { size: "xs", tone: "warning" }).children(messages.text("provisional"))],
    Arr.filter(() => character.isProvisionalName),
  );

/** @stability experimental */
export const memberRow = (seen: Seen, member: CastMember): Drawn => {
  const { html, studio } = seen;
  const { characterId, name } = member.character;
  const choose = Toggle(html, {
    props: {
      pressed: pipe(studio.model.filter.characterIds, Arr.contains(characterId)),
    },
    onToggle: () => StudioMessage.ToggledCharacter({ characterId }),
  })
    .attrs({
      "aria-label": messages.text("filterByCharacter", { name }),
      translate: "no",
    })
    .children(verbatim(name));
  const series = pipe(Option.some(member), voiceOf);
  const who = Cluster(html.div, { gap: "xs", nowrap: true }).children(
    pinOf(seen, member),
    Series(html.span, { series, shape: "swatch" }),
    face(html, member),
    choose,
    ...provisional(html, member),
    nameOf(seen, member),
  );
  const count = messages.text("lineCount", { count: member.lineCount });
  return Cluster(html.li.key(characterId), { gap: "xs", nowrap: true, justify: "between" })
    .attr("data-tree-row", characterId)
    .children(who, Text(html.span, { size: "xs", quiet: true, numeric: true }).children(count));
};

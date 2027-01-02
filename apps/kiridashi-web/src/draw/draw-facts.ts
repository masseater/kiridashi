import { EXPORT_FORMAT } from "@kiridashi/studio-schema";
import { verbatim } from "@r_masseater/plover";
import { Button, ButtonLink, Cluster, Series, Text } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";

import type { CastMember, Line } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";

import { clock, exportUrl, speakerName, speakerOf, sureness, voiceOf } from "./line-facts.ts";
import { ariaOf } from "./seen.ts";
import type { Drawn, Kit, Seen } from "./seen.ts";

/** @stability experimental */
export const facts = ({ html, cast }: Seen, line: Line): Drawn => {
  const speaker = speakerOf(cast, line);
  const percent = sureness(line);
  return Cluster(html.div, { gap: "sm" }).children(
    Series(html.span, { series: voiceOf(speaker), shape: "swatch" }),
    Text(html.span, { bold: true }).attr("translate", "no").children(speakerName(speaker)),
    Text(html.span, { size: "sm", quiet: true, numeric: true }).children(
      clock(line.clampedStartMs),
    ),
    Text(html.span, { size: "sm", quiet: true, numeric: true }).children(
      messages.text("confidence", { value: percent }),
    ),
    ButtonLink(html, {
      href: exportUrl(line, EXPORT_FORMAT.voice),
      external: true,
      variant: "ghost",
      size: "sm",
    })
      .attrs({ download: "", target: "_self" })
      .children(messages.text("downloadWav")),
    ButtonLink(html, {
      href: exportUrl(line, EXPORT_FORMAT.movie),
      external: true,
      variant: "ghost",
      size: "sm",
    })
      .attrs({ download: "", target: "_self" })
      .children(messages.text("downloadMp4")),
  );
};

const choice = (html: Kit, member: CastMember, line: Line): readonly Drawn[] =>
  pipe(
    member.pin,
    Option.map((digit) => {
      const { characterId, name } = member.character;
      const key = Text(html.span, { mono: true, quiet: true });
      const series = pipe(Option.some(member), voiceOf);
      const letter = pipe(String(digit), verbatim);
      return Button(html, {
        onPress: StudioMessage.PressedDigit({ digit }),
        variant: "outline",
        size: "sm",
      })
        .attrs({
          "aria-keyshortcuts": String(digit),
          "aria-pressed": ariaOf(characterId === line.characterId),
          translate: "no",
        })
        .children(
          key.children(letter),
          Series(html.span, { series, shape: "swatch" }),
          verbatim(name),
        );
    }),
    Option.toArray,
  );

/** @stability experimental */
export const assign = ({ html, cast }: Seen, line: Line): Drawn => {
  const choices = pipe(
    cast,
    Arr.flatMap((member) => choice(html, member, line)),
  );
  return Cluster(html.div, { gap: "xs" })
    .attrs({ role: "group", "aria-label": messages.text("assign") })
    .children(...choices);
};

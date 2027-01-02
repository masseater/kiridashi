import { EXPORT_FORMAT, ZERO } from "@kiridashi/studio-schema";
import { verbatim } from "@r_masseater/plover";
import {
  Button,
  ButtonLink,
  Cluster,
  EmptyState,
  Icon,
  Image,
  Series,
  Split,
  Surface,
  Text,
  VirtualList,
} from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import { Download } from "lucide";

import { isUncertain } from "#/lines/index.ts";
import type { Line } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage, currentLine, videoIdOf } from "#/studio/index.ts";
import type { Model, Text as Words } from "#/studio/index.ts";

import {
  clock,
  exportUrl,
  isCorrected,
  speakerName,
  speakerOf,
  sureness,
  thumbUrl,
  voiceOf,
} from "./line-facts.ts";
import { ariaOf } from "./seen.ts";
import type { Drawn, Kit, Seen } from "./seen.ts";

/** @hime5 kiridashi-web.draw.row-height */
const ROW_HEIGHT = 44;

/** @hime5 kiridashi-web.draw.first-rows */
const FIRST_ROWS = 24;

/** @hime5 kiridashi-web.draw.thumb-size */
const THUMB = { width: 64, height: 36 } as const;

const thumbnail = (html: Kit, line: Line): Drawn => {
  const time = clock(line.clampedStartMs);
  const pictures = pipe(
    [Image(html, { ...THUMB, src: thumbUrl(line), alt: verbatim(""), priority: "lazy" })],
    Arr.filter(() => line.thumbReady),
  );
  return Button(html, {
    onPress: StudioMessage.PlayedLine({ lineId: line.utteranceId }),
    variant: "ghost",
  })
    .attr("aria-label", messages.text("playLine", { time }))
    .children(...pictures, Text(html.span, { numeric: true, size: "sm" }).children(time));
};

const mark = (html: Kit, label: Words, isOn: boolean): readonly Drawn[] =>
  pipe(
    [Text(html.span, { size: "sm", tone: "warning" }).children(label)],
    Arr.filter(() => isOn),
  );

const surenessMark = (html: Kit, line: Line): Drawn => {
  const text = sureness(line);
  const element = html.span.attr("title", messages.text("confidence", { value: text }));
  if (isUncertain(line)) {
    return Text(element, { numeric: true, size: "sm", tone: "warning" }).children(text);
  }
  return Text(element, { numeric: true, size: "sm", quiet: true }).children(text);
};

const spoken = (html: Kit, line: Line): Drawn => {
  const text = Text(html.span, { truncate: true, struck: line.isDiscarded })
    .attr("translate", "no")
    .children(verbatim(line.transcript));
  const button = Button(html, {
    onPress: StudioMessage.ChoseLine({ lineId: line.utteranceId }),
    variant: "ghost",
    wide: true,
  }).children(text);
  if (isCorrected(line)) {
    return button.attr("title", verbatim(line.rawTranscript));
  }
  return button;
};

const columns = ({ html, cast }: Seen, line: Line): Drawn => {
  const speaker = speakerOf(cast, line);
  const name = Text(html.span, { size: "sm", truncate: true }).attr("translate", "no");
  const who = Button(html, {
    onPress: pipe(
      speaker,
      Option.match({
        onNone: () => StudioMessage.ChoseLine({ lineId: line.utteranceId }),
        onSome: ({ character }) =>
          StudioMessage.ToggledCharacter({ characterId: character.characterId }),
      }),
    ),
    variant: "ghost",
    wide: true,
  }).children(
    Series(html.span, { series: voiceOf(speaker), shape: "swatch" }),
    name.children(speakerName(speaker)),
  );
  const time = clock(line.clampedStartMs);
  const href = exportUrl(line, EXPORT_FORMAT.voice);
  const save = ButtonLink(html, { href, external: true, variant: "ghost", size: "icon" })
    .attrs({ download: "", target: "_self", "aria-label": messages.text("downloadLine", { time }) })
    .children(Icon(html, { node: Download }));
  const marks = Cluster(html.div, { gap: "xs", nowrap: true, justify: "end" }).children(
    ...mark(html, messages.text("overlap"), line.isOverlapped),
    surenessMark(html, line),
    save,
  );
  const end = Split(html.div, { side: "end", width: "xs", gap: "sm" }).children(
    spoken(html, line),
    marks,
  );
  return Split(html.div, { side: "start", width: "xs", gap: "sm" }).children(
    thumbnail(html, line),
    Split(html.div, { side: "start", width: "xs", gap: "sm" }).children(who, end),
  );
};

/** @hime5 kiridashi-web.draw.followed */
type Followed = Readonly<{
  scrollTo?: Readonly<{
    target: Readonly<{ _tag: "Key"; key: string }>;
    align: "nearest";
    id: string;
  }>;
}>;

const rowOf = (html: Kit, key: string, isCurrent: boolean): ReturnType<Kit["li"]["key"]> => {
  const row = html.li.key(key).attr("aria-current", ariaOf(isCurrent));
  if (isCurrent) {
    return Surface(row, { tone: "accent", padding: "none" });
  }
  return row;
};

const followed = ({ lineId, round }: Model): Followed =>
  pipe(
    lineId,
    Option.map((key) => ({
      scrollTo: {
        target: { _tag: "Key" as const, key },
        align: "nearest" as const,
        id: `${key}-${round}`,
      },
    })),
    Option.getOrElse(() => ({})),
  );

/** @stability experimental */
export const Lines = (seen: Seen): Drawn => {
  const { html, studio, queue } = seen;
  if (queue.length === ZERO) {
    return EmptyState(html, { title: messages.text("noMatch") });
  }
  const current = pipe(
    currentLine(studio),
    Option.map(({ utteranceId }) => utteranceId),
  );
  return VirtualList(html, {
    props: {
      count: queue.length,
      itemSize: ROW_HEIGHT,
      keys: pipe(
        queue,
        Arr.map(({ utteranceId }) => utteranceId),
      ),
      initialCount: FIRST_ROWS,
      dataset: pipe(
        videoIdOf(studio),
        Option.getOrElse(() => ""),
      ),
      ...followed(studio.model),
    },
    view: ({ list, item, items }) => {
      const rows = pipe(
        items,
        Arr.flatMap((index) =>
          pipe(
            Arr.get(queue, index),
            Option.map((line) => {
              const isCurrent = Option.contains<string>(line.utteranceId)(current);
              const element = rowOf(html, line.utteranceId, isCurrent);
              return item({ element, index }).children(columns(seen, line));
            }),
            Option.toArray,
          ),
        ),
      );
      return list(html.ul.attr("aria-label", messages.text("lines"))).children(...rows);
    },
  });
};

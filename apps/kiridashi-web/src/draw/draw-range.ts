import { Cluster, Layers, PlotCanvas, Stack, Text } from "@r_masseater/plover/ui";
import { Option, pipe } from "effect";
import { Minus, Plus } from "lucide";

import type { Line } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { DrawNeedle, DrawWave } from "#/player/index.ts";
import { StudioMessage } from "#/studio/index.ts";

import { IconButton } from "./draw-transport.ts";
import { vocalUrl } from "./line-facts.ts";
import type { Drawn, Kit } from "./seen.ts";

/** @hime5 kiridashi-web.draw.wave-size */
const WAVE = { width: "1200", height: "96" } as const;

/** @hime5 kiridashi-web.draw.padding-step-ms */
const STEP_MS = 50;

const wave = (html: Kit, line: Line): Drawn => {
  const clip = { clipStartMs: line.clampedStartMs, clipEndMs: line.clampedEndMs };
  const drawn = DrawWave({
    ...clip,
    url: vocalUrl(line),
    voiceStartMs: line.startMs,
    voiceEndMs: line.endMs,
  });
  const canvas = PlotCanvas(html.canvas).attrs({
    ...WAVE,
    role: "img",
    "aria-label": messages.text("sliceRange"),
  });
  const needle = PlotCanvas(html.canvas).attrs({ ...WAVE, "aria-hidden": "true" });
  return Layers(html.div).children(
    pipe(
      canvas,
      Option.liftPredicate(() => line.vocalReady),
      Option.match({ onNone: () => canvas, onSome: (ready) => ready.onMount(drawn) }),
    ),
    needle.onMount(DrawNeedle(clip)),
  );
};

/** @stability experimental */
export const Range = (html: Kit, line: Line): Drawn => {
  const head = Cluster(html.div, { gap: "xs", nowrap: true }).children(
    IconButton(html, {
      node: Plus,
      label: messages.text("headLonger"),
      key: "]",
      message: StudioMessage.AdjustedPadding({ side: "head", delta: STEP_MS }),
    }),
    IconButton(html, {
      node: Minus,
      label: messages.text("headShorter"),
      key: "[",
      message: StudioMessage.AdjustedPadding({ side: "head", delta: -STEP_MS }),
    }),
    Text(html.span, { size: "sm", numeric: true }).children(
      messages.text("headPadding", { ms: line.padPreMs }),
    ),
  );
  const tail = Cluster(html.div, { gap: "xs", nowrap: true }).children(
    Text(html.span, { size: "sm", numeric: true }).children(
      messages.text("tailPadding", { ms: line.padPostMs }),
    ),
    IconButton(html, {
      node: Minus,
      label: messages.text("tailShorter"),
      key: ";",
      message: StudioMessage.AdjustedPadding({ side: "tail", delta: -STEP_MS }),
    }),
    IconButton(html, {
      node: Plus,
      label: messages.text("tailLonger"),
      key: "'",
      message: StudioMessage.AdjustedPadding({ side: "tail", delta: STEP_MS }),
    }),
  );
  return Stack(html.div, { gap: "xs" }).children(
    wave(html, line),
    Cluster(html.div, { justify: "between" }).children(head, tail),
  );
};

import { verbatim } from "@r_masseater/plover";
import { Frame, Layers, Overlay, Text } from "@r_masseater/plover/ui";
import { Option, pipe } from "effect";
import { Mount } from "effect/ui";

import type { Line } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { PlayTakes } from "#/player/index.ts";
import { StudioMessage } from "#/studio/index.ts";
import type { Model } from "#/studio/index.ts";

import { takeOf, vocalUrl } from "./line-facts.ts";
import type { Drawn, Kit } from "./seen.ts";

/** @hime5 kiridashi-web.draw.screen-size */
const SCREEN = { width: "1280", height: "720" } as const;

const voice = (html: Kit, line: Line): Drawn =>
  pipe(
    html.audio.attrs({ preload: "auto" }),
    Option.liftPredicate(() => line.vocalReady),
    Option.match({
      onNone: () => html.audio,
      onSome: (audio) => audio.attr("src", vocalUrl(line)),
    }),
  );

/** @stability experimental */
export const Screen = (html: Kit, model: Model, line: Line): Drawn => {
  const subtitle = Text(Overlay(html.p, { at: "bottom", scrim: true }), { size: "lg", bold: true })
    .attrs({ translate: "no", "data-subtitle": "" })
    .children(verbatim(line.transcript));
  const picture = html.video.attrs({
    ...SCREEN,
    src: `/api/videos/${line.videoId}/stream`,
    preload: "auto",
    playsinline: "",
    "aria-label": messages.text("player"),
  });
  const ended = PlayTakes(takeOf(model, line)).pipe(
    Mount.map((lineId) => StudioMessage.FinishedLine({ lineId })),
  );
  const stage = Layers(html.div.key(line.videoId))
    .onMount(ended)
    .children(Frame(html.div, { ratio: "video" }).children(picture, subtitle), voice(html, line));
  return html.div.children(stage);
};

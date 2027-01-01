import { Button, Cluster, Icon, Toggle } from "@r_masseater/plover/ui";
import type { IconNode } from "lucide";
import { Ban, ChevronLeft, ChevronRight, Play, RotateCcw, Square } from "lucide";

import type { Line } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";
import type { Message, Model, Text } from "#/studio/index.ts";

import { ChooseOne } from "./choose-one.ts";
import type { Drawn, Kit } from "./seen.ts";

/** @hime5 kiridashi-web.draw.deed */
type Deed = Readonly<{ node: IconNode; label: Text; key: string; message: Message }>;

/** @stability experimental */
export const IconButton = (html: Kit, { node, label, key, message }: Deed): Drawn =>
  Button(html, { onPress: message, variant: "outline", size: "icon" })
    .attrs({ "aria-label": label, title: label, "aria-keyshortcuts": key })
    .children(Icon(html, { node }));

const playing = ({ isPlaying }: Model): Pick<Deed, "label" | "node"> => {
  if (isPlaying) {
    return { node: Square, label: messages.text("stop") };
  }
  return { node: Play, label: messages.text("play") };
};

const discarding = ({ isDiscarded }: Line): Pick<Deed, "label" | "node"> => {
  if (isDiscarded) {
    return { node: RotateCcw, label: messages.text("restoreLine") };
  }
  return { node: Ban, label: messages.text("discardLine") };
};

const soundtrack = (html: Kit, { isPure }: Model): Drawn => {
  const sounds = { true: "pure", false: "movie" } as const;
  return ChooseOne(html, {
    name: "soundtrack",
    label: messages.text("soundtrack"),
    value: sounds[`${isPure}`],
    choices: [
      {
        value: "movie",
        label: messages.text("movieSound"),
        message: StudioMessage.ChoseVoice({ isPure: false }),
      },
      {
        value: "pure",
        label: messages.text("pureVoice"),
        message: StudioMessage.ChoseVoice({ isPure: true }),
      },
    ],
  });
};

const mode = (html: Kit, { playMode }: Model): Drawn =>
  ChooseOne(html, {
    name: "play-mode",
    label: messages.text("playMode"),
    value: playMode,
    choices: [
      {
        value: "once",
        label: messages.text("playOnce"),
        message: StudioMessage.ChosePlayMode({ mode: "once" }),
      },
      {
        value: "loop",
        label: messages.text("playLoop"),
        message: StudioMessage.ChosePlayMode({ mode: "loop" }),
      },
      {
        value: "digest",
        label: messages.text("playDigest"),
        message: StudioMessage.ChosePlayMode({ mode: "digest" }),
      },
    ],
  });

/** @stability experimental */
export const Transport = (html: Kit, model: Model, line: Line): Drawn => {
  const previous = IconButton(html, {
    node: ChevronLeft,
    label: messages.text("previousLine"),
    key: "K",
    message: StudioMessage.SteppedLine({ offset: -1 }),
  });
  const play = IconButton(html, {
    ...playing(model),
    key: "Space",
    message: StudioMessage.ToggledPlay(),
  });
  const next = IconButton(html, {
    node: ChevronRight,
    label: messages.text("nextLine"),
    key: "J",
    message: StudioMessage.SteppedLine({ offset: 1 }),
  });
  const discard = IconButton(html, {
    ...discarding(line),
    key: "D",
    message: StudioMessage.ToggledDiscard(),
  });
  const advance = Toggle(html, {
    props: { pressed: model.isAdvancing },
    onToggle: () => StudioMessage.ToggledAdvance(),
  }).children(messages.text("advanceAfterAssign"));
  return Cluster(html.div, { gap: "sm" }).children(
    Cluster(html.div, { gap: "xs", nowrap: true }).children(previous, play, next, discard),
    mode(html, model),
    soundtrack(html, model),
    advance,
  );
};

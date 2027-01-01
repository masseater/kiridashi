import { Button, Cluster, FileDrop, FilterForm, Input, Stack, Text } from "@r_masseater/plover/ui";
import { Array as Arr, Match, Option, pipe } from "effect";

import { messages as texts } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";

import type { Drawn, Seen } from "./seen.ts";

/** @hime5 kiridashi-web.draw.movie-types */
const MOVIE_TYPES = ["video/*", ".mkv", ".mp4", ".mov", ".webm", ".ts", ".m2ts"] as const;

/** @stability experimental */
export const Intake = ({ html, studio }: Seen): Drawn => {
  const path = Input(html, {
    label: texts.text("moviePath"),
    autocomplete: "off",
    value: studio.model.path,
    placeholder: texts.text("moviePathExample"),
    onUpdate: (value) => StudioMessage.EditedPath({ value }),
  });
  const add = Button(html, { props: { type: "submit" }, variant: "outline" }).children(
    texts.text("addMovie"),
  );
  const form = FilterForm(html, {
    onSubmit: StudioMessage.SubmittedPath(),
    children: [Cluster(html.div, { gap: "xs", nowrap: true }).children(path, add)],
  });
  const drop = FileDrop(html, {
    props: { accept: MOVIE_TYPES },
    onEmit: (event) =>
      pipe(
        Match.value(event),
        Match.tag("Picked", ({ files }) => Arr.head(files)),
        Match.orElse(() => Option.none<File>()),
        Option.match({
          onNone: () => StudioMessage.Failed({ message: texts.text("notMovie") }),
          onSome: ({ name, size }) => StudioMessage.DroppedMovie({ name, byteLength: size }),
        }),
      ),
    view: ({ root, trigger }) => {
      const pick = trigger(html.button).children(texts.text("pickMovie"));
      const words = Text(html.span, { size: "sm", quiet: true }).children(texts.text("dropMovie"));
      return root(html.div).children(pick, words);
    },
  });
  return Stack(html.div, { gap: "xs", padding: "sm" }).children(drop, form);
};

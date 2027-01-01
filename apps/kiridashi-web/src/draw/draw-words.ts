import { InlineEdit, inlineEditEvents } from "@r_masseater/dorvelin/behaviors";
import { verbatim } from "@r_masseater/plover";
import { Button, Cluster, Input, Text } from "@r_masseater/plover/ui";
import { Array as Arr, pipe } from "effect";

import type { Line } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";

import { isCorrected } from "./line-facts.ts";
import type { Drawn, Seen } from "./seen.ts";

/** @stability experimental */
export const words = ({ html, studio }: Seen, line: Line): Drawn => {
  const { isEditing } = studio.model;
  return InlineEdit(html, {
    key: line.utteranceId,
    props: { value: line.transcript, editing: isEditing },
    onEmit: (event) =>
      inlineEditEvents().match(event, {
        RequestedEdit: () => StudioMessage.ClickedEdit(),
        Committed: ({ value }) => StudioMessage.CommittedTranscript({ value }),
        Cancelled: () => StudioMessage.CancelledEdit(),
      }),
    view: ({ display, input }) => {
      if (isEditing) {
        const label = messages.text("transcript");
        return input(Input(html, { label, autocomplete: "off", value: line.transcript }));
      }
      const shown = Text(html.span, { size: "lg" })
        .attr("translate", "no")
        .children(verbatim(line.transcript));
      const button = Button(html, { variant: "ghost", wide: true })
        .attrs({ title: messages.text("editTranscript"), "aria-keyshortcuts": "E" })
        .children(shown);
      return html.div.children(display(button));
    },
  });
};

/** @stability experimental */
export const raw = ({ html }: Seen, line: Line): readonly Drawn[] => {
  const label = Text(html.span, { size: "xs", quiet: true }).children(
    messages.text("rawTranscript"),
  );
  const heard = Text(html.span, { size: "sm", quiet: true })
    .attr("translate", "no")
    .children(verbatim(line.rawTranscript));
  return pipe(
    [Cluster(html.p, { gap: "xs" }).children(label, heard)],
    Arr.filter(() => isCorrected(line)),
  );
};

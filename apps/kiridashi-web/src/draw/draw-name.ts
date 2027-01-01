import { InlineEdit, inlineEditEvents } from "@r_masseater/dorvelin/behaviors";
import { verbatim } from "@r_masseater/plover";
import { Button, Icon, Input, Text } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import { Pencil } from "lucide";

import type { CastMember } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";

import { ariaOf } from "./seen.ts";
import type { Drawn, Seen } from "./seen.ts";

/** @stability experimental */
export const nameOf = ({ html, studio }: Seen, { character }: CastMember): Drawn => {
  const { characterId, name } = character;
  const isEditing = Option.contains<string>(characterId)(studio.model.renaming);
  return InlineEdit(html, {
    key: characterId,
    props: { value: name, editing: isEditing },
    onEmit: (event) =>
      inlineEditEvents().match(event, {
        RequestedEdit: () => StudioMessage.ClickedRename({ characterId }),
        Committed: ({ value }) => StudioMessage.CommittedName({ characterId, value }),
        Cancelled: () => StudioMessage.CancelledRename(),
      }),
    view: ({ display, input }) => {
      if (isEditing) {
        const label = messages.text("characterName");
        return input(Input(html, { label, autocomplete: "off", value: name }));
      }
      const label = messages.text("renameCharacter", { name });
      const pencil = Icon(html, { node: Pencil, size: "sm" });
      const button = Button(html, { variant: "ghost", size: "icon" })
        .attr("aria-label", label)
        .children(pencil);
      return html.span.children(display(button));
    },
  });
};

/** @stability experimental */
export const pinOf = ({ html, studio }: Seen, { character, pin }: CastMember): Drawn => {
  const { characterId, name } = character;
  const isPinning = Option.contains<string>(characterId)(studio.model.pinning);
  const label = pipe(
    pin,
    Option.match({
      onNone: () => messages.text("unpinned"),
      onSome: (digit) => verbatim(String(digit)),
    }),
  );
  const shown = pipe(
    [messages.text("pressNumber")],
    Arr.filter(() => isPinning),
    Arr.append(label),
    Arr.headNonEmpty,
  );
  return Button(html, {
    onPress: StudioMessage.ClickedPin({ characterId }),
    variant: "ghost",
    size: "sm",
  })
    .attrs({
      "aria-label": messages.text("pinCharacter", { name }),
      "aria-pressed": ariaOf(isPinning),
    })
    .children(Text(html.span, { mono: true }).children(shown));
};

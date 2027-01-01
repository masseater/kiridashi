import { ConfirmDialog } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";

import type { CastMember } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage } from "#/studio/index.ts";

import type { Drawn, Seen } from "./seen.ts";

/** @stability experimental */
export const MergeDialog = ({ html, studio, cast }: Seen): readonly Drawn[] => {
  const member = (characterId: string): Option.Option<CastMember> =>
    pipe(
      cast,
      Arr.findFirst(({ character }) => character.characterId === characterId),
    );
  return pipe(
    studio.model.merging,
    Option.flatMap(({ source, target }) =>
      Option.all({ source: member(source), target: member(target) }),
    ),
    Option.map(({ source, target }) =>
      ConfirmDialog(html, {
        open: true,
        title: messages.text("mergeTitle", {
          source: source.character.name,
          target: target.character.name,
        }),
        description: messages.text("mergeDescription", {
          source: source.character.name,
          target: target.character.name,
          count: source.lineCount,
        }),
        confirm: messages.text("merge"),
        onConfirm: () => StudioMessage.ConfirmedMerge(),
        onCancel: StudioMessage.CancelledMerge(),
      }),
    ),
    Option.toArray,
  );
};

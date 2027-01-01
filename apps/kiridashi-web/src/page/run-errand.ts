import { Match, pipe } from "effect";
import type { Component } from "effect/ui";
import { Command } from "effect/ui";

import { FindDropped, SaveZip, SendCommand } from "#/api/index.ts";
import type { ApiFailed } from "#/api/index.ts";
import { StudioMessage, WritePrefs, videoIdOf } from "#/studio/index.ts";
import type { Errand, Message, Studio } from "#/studio/index.ts";

const failed = ({ message }: ApiFailed): Message => StudioMessage.Failed({ message });

/** @hime5 kiridashi-web.page.issued */
type Issued = Command.Command<Component.Noop | Message, FindDropped | SaveZip | SendCommand>;

/** @stability experimental */
export const commandOf = (errand: Errand, studio: Studio): Issued =>
  pipe(
    Match.value(errand),
    Match.tagsExhaustive({
      Send: ({ command }) =>
        pipe(
          SendCommand.make({ command, videoId: videoIdOf(studio) }),
          Command.match({ onSuccess: () => StudioMessage.SavedCommand(), onFailure: failed }),
        ),
      Locate: ({ dropped }) =>
        pipe(
          FindDropped.make(dropped),
          Command.match({
            onSuccess: ({ sourcePath }) =>
              StudioMessage.LocatedMovie({ name: dropped.name, sourcePath }),
            onFailure: failed,
          }),
        ),
      SaveZip: ({ request, fileName }) =>
        pipe(
          SaveZip.make({ ...request, fileName }),
          Command.match({ onSuccess: () => StudioMessage.SavedZip(), onFailure: failed }),
        ),
      SavePrefs: () => {
        const { isAdvancing, pins } = studio.model;
        return pipe(WritePrefs.make({ isAdvancing, pins }), Command.asNoop);
      },
    }),
  );

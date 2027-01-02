import { ONE, ZERO } from "@kiridashi/studio-schema";
import type { DroppedFile, ExportZipRequest, VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { linesMatching } from "#/lines/index.ts";
import type { AnyCommand, Ledger, Line, Overview, Pins } from "#/lines/index.ts";

import type { Model } from "./studio-model.ts";

/** @hime5 kiridashi-web.studio.studio */
export type Studio = Readonly<{
  model: Model;
  overview: Option.Option<Overview>;
  ledger: Ledger;
}>;

/** @hime5 kiridashi-web.studio.errand */
export type Errand =
  | Readonly<{ _tag: "Send"; command: AnyCommand }>
  | Readonly<{ _tag: "Locate"; dropped: typeof DroppedFile.Type }>
  | Readonly<{ _tag: "SaveZip"; request: typeof ExportZipRequest.Type; fileName: string }>
  | Readonly<{ _tag: "SavePrefs" }>;

/** @hime5 kiridashi-web.studio.decision */
export type Decision = Readonly<{ model: Model; errands: readonly Errand[] }>;

/**
 * @hime5 kiridashi-web.studio.empty-ledger
 * @stability experimental
 */
export const EMPTY_LEDGER: Ledger = { characters: [], utterances: [] };

/** @stability experimental */
export const only = (model: Model): Decision => ({ model, errands: [] });

/** @stability experimental */
export const sending = (model: Model, command: AnyCommand): Decision => ({
  model,
  errands: [{ _tag: "Send", command }],
});

/** @stability experimental */
export const videoIdOf = ({
  model,
  overview,
}: Omit<Studio, "ledger">): Option.Option<typeof VideoId.Type> =>
  pipe(
    model.videoId,
    Option.orElse(() =>
      pipe(
        overview,
        Option.flatMap(({ videos }) => Arr.head(videos)),
        Option.map(({ video }) => video.videoId),
      ),
    ),
  );

/** @stability experimental */
export const pinsOf = ({ model, overview }: Omit<Studio, "ledger">): Pins =>
  pipe(
    videoIdOf({ model, overview }),
    Option.flatMap((videoId) => pipe(model.pins, Rec.get<string>(videoId))),
    Option.getOrElse(() => []),
  );

/** @stability experimental */
export const queueOf = ({ model, ledger }: Studio): readonly Line[] =>
  linesMatching(ledger.utterances, model.filter);

/** @stability experimental */
export const currentLine = (studio: Studio): Option.Option<Line> =>
  pipe(
    studio.model.lineId,
    Option.flatMap((lineId) =>
      pipe(
        studio.ledger.utterances,
        Arr.findFirst(({ utteranceId }) => utteranceId === lineId),
      ),
    ),
    Option.orElse(() => Arr.head(queueOf(studio))),
  );

/** @stability experimental */
export const neighbour = (studio: Studio, offset: number): Option.Option<Line> =>
  pipe(
    currentLine(studio),
    Option.flatMap(({ utteranceIndex }) => {
      const queue = queueOf(studio);
      if (offset >= ZERO) {
        return pipe(
          queue,
          Arr.findFirst((line) => line.utteranceIndex > utteranceIndex),
        );
      }
      return pipe(
        queue,
        Arr.findLast((line) => line.utteranceIndex < utteranceIndex),
      );
    }),
  );

/** @stability experimental */
export const standingOn = (model: Model, line: Line): Model => ({
  ...model,
  lineId: Option.some(line.utteranceId),
  isEditing: false,
  round: model.round + ONE,
});

/** @stability experimental */
export const overviewTitle = (studio: Studio): string =>
  pipe(
    Option.all({ overview: studio.overview, videoId: videoIdOf(studio) }),
    Option.flatMap(({ overview, videoId }) =>
      pipe(
        overview.videos,
        Arr.findFirst(({ video }) => video.videoId === videoId),
      ),
    ),
    Option.match({ onNone: () => "kiridashi", onSome: ({ video }) => video.title }),
  );

import { ONE } from "@kiridashi/studio-schema";
import { Option, pipe } from "effect";

import type { MessageOf } from "./studio-message.ts";
import { currentLine, neighbour, only, standingOn } from "./studio-state.ts";
import type { Decision, Studio } from "./studio-state.ts";

const finished = (studio: Studio): Decision => {
  const { model } = studio;
  if (model.playMode === "loop") {
    return only({ ...model, round: model.round + ONE });
  }
  return pipe(
    neighbour(studio, ONE),
    Option.filter(() => model.playMode === "digest"),
    Option.match({
      onNone: () => only({ ...model, isPlaying: false }),
      onSome: (line) => only(standingOn(model, line)),
    }),
  );
};

/**
 * @hime5 kiridashi-web.studio.decide-player
 * @stability experimental
 */
export const PLAYER = {
  ChoseLine:
    ({ lineId }: MessageOf<"ChoseLine">) =>
    ({ model }: Studio): Decision =>
      only({
        ...model,
        lineId: Option.some(lineId),
        isEditing: false,
        isPlaying: false,
        round: model.round + ONE,
      }),
  PlayedLine:
    ({ lineId }: MessageOf<"PlayedLine">) =>
    ({ model }: Studio): Decision =>
      only({
        ...model,
        lineId: Option.some(lineId),
        isEditing: false,
        isPlaying: true,
        round: model.round + ONE,
      }),
  SteppedLine:
    ({ offset }: MessageOf<"SteppedLine">) =>
    (studio: Studio): Decision =>
      pipe(
        neighbour(studio, offset),
        Option.match({
          onNone: () => only(studio.model),
          onSome: (line) => only(standingOn(studio.model, line)),
        }),
      ),
  ToggledPlay:
    () =>
    (studio: Studio): Decision =>
      pipe(
        currentLine(studio),
        Option.match({
          onNone: () => only(studio.model),
          onSome: ({ utteranceId }) =>
            only({
              ...studio.model,
              lineId: Option.some(utteranceId),
              isPlaying: !studio.model.isPlaying,
            }),
        }),
      ),
  FinishedLine:
    ({ lineId }: MessageOf<"FinishedLine">) =>
    (studio: Studio): Decision => {
      if (studio.model.isPlaying && Option.contains<string>(lineId)(studio.model.lineId)) {
        return finished(studio);
      }
      return only(studio.model);
    },
  ChosePlayMode:
    ({ mode }: MessageOf<"ChosePlayMode">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, playMode: mode }),
  ChoseVoice:
    ({ isPure }: MessageOf<"ChoseVoice">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, isPure }),
  ToggledVoice:
    () =>
    ({ model }: Studio): Decision =>
      only({ ...model, isPure: !model.isPure }),
  SavedCommand:
    () =>
    ({ model }: Studio): Decision =>
      only(model),
  Failed:
    ({ message }: MessageOf<"Failed">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, isSavingZip: false, notice: Option.some(message) }),
  DismissedNotice:
    () =>
    ({ model }: Studio): Decision =>
      only({ ...model, notice: Option.none() }),
} as const;

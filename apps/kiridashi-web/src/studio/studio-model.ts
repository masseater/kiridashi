import { CharacterId, UtteranceId, VideoId, ZERO } from "@kiridashi/studio-schema";
import { Option, Schema } from "effect";

import { LineFilter, OPEN_FILTER } from "#/lines/index.ts";

/** @hime5 kiridashi-web.studio.play-mode */
export const PlayMode = Schema.Literals(["once", "loop", "digest"]);

/** @hime5 kiridashi-web.studio.merging */
export const Merging = Schema.Struct({ source: CharacterId, target: CharacterId });

/** @hime5 kiridashi-web.studio.prefs */
export const Prefs = Schema.Struct({
  isAdvancing: Schema.Boolean,
  pins: Schema.Record(Schema.String, Schema.Array(Schema.String)),
});

/** @hime5 kiridashi-web.studio.studio-model */
export const StudioModel = Schema.Struct({
  ...Prefs.fields,
  videoId: Schema.Option(VideoId),
  filter: LineFilter,
  lineId: Schema.Option(UtteranceId),
  isPlaying: Schema.Boolean,
  isPure: Schema.Boolean,
  playMode: PlayMode,
  round: Schema.Int,
  isEditing: Schema.Boolean,
  renaming: Schema.Option(CharacterId),
  pinning: Schema.Option(CharacterId),
  merging: Schema.Option(Merging),
  isCastOpen: Schema.Boolean,
  isSavingZip: Schema.Boolean,
  path: Schema.String,
  notice: Schema.Option(Schema.String),
});

export type Model = typeof StudioModel.Type;

/**
 * @hime5 kiridashi-web.studio.fresh
 * @stability experimental
 */
export const FRESH: Model = {
  isAdvancing: true,
  pins: {},
  videoId: Option.none(),
  filter: OPEN_FILTER,
  lineId: Option.none(),
  isPlaying: false,
  isPure: false,
  playMode: "once",
  round: ZERO,
  isEditing: false,
  renaming: Option.none(),
  pinning: Option.none(),
  merging: Option.none(),
  isCastOpen: false,
  isSavingZip: false,
  path: "",
  notice: Option.none(),
};

import {
  BackendKind,
  CharacterId,
  ColabGpuTier,
  ExportFormat,
  GpuStageName,
  UtteranceId,
  VideoId,
} from "@kiridashi/studio-schema";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";

import { PlayMode, Prefs } from "./studio-model.ts";

/** @hime5 kiridashi-web.studio.filter-switch */
export const FILTER_SWITCH = {
  overlap: "isOverlapHidden",
  discarded: "isDiscardedShown",
  uncertain: "isOnlyUncertain",
} as const;

export const FilterSwitch = Schema.Literals([
  FILTER_SWITCH.overlap,
  FILTER_SWITCH.discarded,
  FILTER_SWITCH.uncertain,
]);

/** @hime5 kiridashi-web.studio.padding-side */
export const PaddingSide = Schema.Literals(["head", "tail"]);

/**
 * @hime5 kiridashi-web.studio.studio-message
 * @stability experimental
 */
export const StudioMessage = UiSchema.TaggedEnum({
  EditedPath: { value: Schema.String },
  SubmittedPath: {},
  DroppedMovie: { name: Schema.String, byteLength: Schema.Int },
  LocatedMovie: { name: Schema.String, sourcePath: Schema.NullOr(Schema.NonEmptyString) },
  ChoseVideo: { videoId: VideoId },
  ClickedPause: { videoId: VideoId },
  ClickedResume: { videoId: VideoId },
  ChangedPlace: { stage: GpuStageName, place: BackendKind },
  ChangedGpu: { tier: ColabGpuTier },
  ToggledFallback: {},

  ClickedRename: { characterId: CharacterId },
  CommittedName: { characterId: CharacterId, value: Schema.String },
  CancelledRename: {},
  ClickedPin: { characterId: CharacterId },
  DroppedCharacter: { source: Schema.String, target: Schema.String },
  ConfirmedMerge: {},
  CancelledMerge: {},

  ToggledCharacter: { characterId: CharacterId },
  PickedCast: { characterIds: Schema.Array(Schema.String) },
  OpenedCast: { isOpen: Schema.Boolean },
  EditedSearch: { value: Schema.String },
  ToggledFilter: { key: FilterSwitch },
  ClearedFilter: {},

  ChoseLine: { lineId: UtteranceId },
  PlayedLine: { lineId: UtteranceId },
  SteppedLine: { offset: Schema.Int },
  PressedDigit: { digit: Schema.Int },
  ClickedEdit: {},
  CommittedTranscript: { value: Schema.String },
  CancelledEdit: {},
  ToggledDiscard: {},
  AdjustedPadding: { side: PaddingSide, delta: Schema.Int },
  ToggledAdvance: {},
  ClickedZip: { format: ExportFormat },
  SavedZip: {},

  ToggledPlay: {},
  FinishedLine: { lineId: Schema.String },
  ChosePlayMode: { mode: PlayMode },
  ChoseVoice: { isPure: Schema.Boolean },
  ToggledVoice: {},

  SavedCommand: {},
  Failed: { message: Schema.String },
  FellBack: { stage: GpuStageName },
  DismissedNotice: {},
  ReceivedLedger: {},
  RestoredPrefs: Prefs.fields,
});

export type Message = typeof StudioMessage.Type;

export type MessageOf<Tag extends Message["_tag"]> = Extract<Message, { readonly _tag: Tag }>;

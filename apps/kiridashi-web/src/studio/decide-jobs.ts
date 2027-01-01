import { Option, String as Str, pipe } from "effect";

import type { Overview } from "#/lines/index.ts";
import { messages } from "#/messages.ts";

import { stageName } from "./stage-names.ts";
import type { MessageOf } from "./studio-message.ts";
import type { Model } from "./studio-model.ts";
import { only, sending } from "./studio-state.ts";
import type { Decision, Studio } from "./studio-state.ts";

type Settings = Overview["settings"];

const routed = ({ model, overview }: Studio, change: (settings: Settings) => Settings): Decision =>
  pipe(
    overview,
    Option.match({
      onNone: () => only(model),
      onSome: ({ settings }) =>
        sending(model, { _tag: "UpdateRoutingConfig", ...change(settings) }),
    }),
  );

const ingesting = (model: Model, sourcePath: string): Decision =>
  sending({ ...model, path: "", notice: Option.none() }, { _tag: "IngestVideo", sourcePath });

/**
 * @hime5 kiridashi-web.studio.decide-jobs
 * @stability experimental
 */
export const JOBS = {
  EditedPath:
    ({ value }: MessageOf<"EditedPath">) =>
    ({ model }: Studio): Decision =>
      only({ ...model, path: value }),
  SubmittedPath:
    () =>
    ({ model }: Studio): Decision => {
      const path = Str.trim(model.path);
      if (Str.isEmpty(path)) {
        return only(model);
      }
      return ingesting(model, path);
    },
  DroppedMovie:
    ({ name, byteLength }: MessageOf<"DroppedMovie">) =>
    ({ model }: Studio): Decision => ({
      model,
      errands: [{ _tag: "Locate", dropped: { name, byteLength } }],
    }),
  LocatedMovie:
    ({ name, sourcePath }: MessageOf<"LocatedMovie">) =>
    ({ model }: Studio): Decision =>
      pipe(
        Option.fromNullOr(sourcePath),
        Option.match({
          onNone: () =>
            only({
              ...model,
              path: name,
              notice: Option.some(messages.text("notLocated", { name })),
            }),
          onSome: (path) => ingesting(model, path),
        }),
      ),
  ChoseVideo:
    ({ videoId }: MessageOf<"ChoseVideo">) =>
    ({ model }: Studio): Decision =>
      only({
        ...model,
        videoId: Option.some(videoId),
        lineId: Option.none(),
        isPlaying: false,
        isEditing: false,
        filter: { ...model.filter, characterIds: [] },
      }),
  ClickedPause:
    ({ videoId }: MessageOf<"ClickedPause">) =>
    ({ model }: Studio): Decision =>
      sending(model, { _tag: "PauseVideoJob", videoId }),
  ClickedResume:
    ({ videoId }: MessageOf<"ClickedResume">) =>
    ({ model }: Studio): Decision =>
      sending(model, { _tag: "ResumeVideoJob", videoId }),
  ChangedPlace:
    ({ stage, place }: MessageOf<"ChangedPlace">) =>
    (studio: Studio): Decision =>
      routed(studio, (settings) => ({
        ...settings,
        routing: { ...settings.routing, [stage]: place },
      })),
  ChangedGpu:
    ({ tier }: MessageOf<"ChangedGpu">) =>
    (studio: Studio): Decision =>
      routed(studio, (settings) => ({ ...settings, colabGpuPreference: tier })),
  ToggledFallback:
    () =>
    (studio: Studio): Decision =>
      routed(studio, (settings) => ({
        ...settings,
        autoFallbackToLocal: !settings.autoFallbackToLocal,
      })),
  FellBack:
    ({ stage }: MessageOf<"FellBack">) =>
    ({ model }: Studio): Decision => {
      const words = messages.text("fellBack", { stage: stageName(stage) });
      return only({ ...model, notice: Option.some(words) });
    },
} as const;

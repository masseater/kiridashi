import type { VideoId } from "@kiridashi/studio-schema";
import { Context, Option } from "effect";

/** @hime5 kiridashi.pipeline.current-video */
export const CurrentVideo = Context.Reference<Option.Option<typeof VideoId.Type>>(
  "@kiridashi/server/pipeline/current-video/CurrentVideo",
  { defaultValue: Option.none },
);

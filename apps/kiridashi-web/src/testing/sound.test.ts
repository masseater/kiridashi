import { expect, layer } from "@effect/vitest";
import { Effect } from "effect";
import { FetchHttpClient } from "effect/http";

import { streamStatuses } from "./ask-studio.ts";
import { openStudio, until } from "./open-studio.ts";
import type { StudioScreen } from "./open-studio.ts";

/** @hime5 kiridashi-web.tests.partial-content */
const PARTIAL_CONTENT = 206;

const soundOf = (
  studio: StudioScreen,
): Readonly<{ isPlaying: boolean; isMovieMuted: boolean; isVoiceMuted: boolean }> => {
  const video = studio.media("video");
  const audio = studio.media("audio");
  return {
    isPlaying: !video.paused && !audio.paused,
    isMovieMuted: video.muted,
    isVoiceMuted: audio.muted,
  };
};

layer(FetchHttpClient.layer, { excludeTestServices: true })("the built Clip Studio", (it) => {
  it.effect("seeks the movie by ranges and switches to the pure voice while it plays", () =>
    Effect.gen(function* sound() {
      const studio = yield* openStudio;
      yield* studio.choose("再生のしかた", "ループ");
      yield* studio.press("jj ");
      yield* until(() => soundOf(studio).isPlaying);
      const movie = soundOf(studio);
      yield* studio.press("v");
      const voice = soundOf(studio);
      const statuses = yield* streamStatuses;

      expect({ movie, voice, statuses }).toStrictEqual({
        movie: { isPlaying: true, isMovieMuted: false, isVoiceMuted: true },
        voice: { isPlaying: true, isMovieMuted: true, isVoiceMuted: false },
        statuses: [PARTIAL_CONTENT],
      });
    }),
  );
});

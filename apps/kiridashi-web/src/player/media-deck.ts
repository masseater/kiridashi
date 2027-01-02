import { ZERO } from "@kiridashi/studio-schema";
import { Effect, Number as Num, Option, Schedule, pipe } from "effect";

import { MediaRefused } from "./media-refused.ts";
import type { AnyTake } from "./take.ts";

/** @hime5 kiridashi-web.player.media-deck.second-ms */
const SECOND_MS = 1000;

/** @hime5 kiridashi-web.player.shortest-wait-ms */
const SHORTEST_WAIT_MS = 8;

/** @hime5 kiridashi-web.player.seek-limit */
const SEEK_LIMIT = "5 seconds";

/** @hime5 kiridashi-web.player.media-deck */
export type MediaDeck = Readonly<{ picture: HTMLVideoElement; voice: HTMLAudioElement }>;

/** @stability experimental */
export const deckIn = (stage: HTMLElement): Option.Option<MediaDeck> =>
  Option.all({
    picture: Option.fromNullOr(stage.querySelector("video")),
    voice: Option.fromNullOr(stage.querySelector("audio")),
  });

const heard = (media: HTMLMediaElement, name: string): Effect.Effect<void> =>
  Effect.callback((resume) => {
    const answer = (): void => {
      resume(Effect.void);
    };
    media.addEventListener(name, answer, { once: true });
    media.addEventListener("error", answer, { once: true });
    return Effect.sync(() => {
      media.removeEventListener(name, answer);
      media.removeEventListener("error", answer);
    });
  });

const isBroken = (media: HTMLMediaElement): boolean => media.error instanceof MediaError;

const loaded = (media: HTMLMediaElement): Effect.Effect<void> => {
  if (media.readyState >= HTMLMediaElement.HAVE_METADATA || isBroken(media)) {
    return Effect.void;
  }
  return heard(media, "loadedmetadata");
};

const sought = (media: HTMLMediaElement, seconds: number): Effect.Effect<void> =>
  Effect.suspend(() => {
    if (isBroken(media) || media.currentTime === seconds) {
      return Effect.void;
    }
    const arrival = heard(media, "seeked");
    return pipe(
      Effect.sync(() => {
        media.currentTime = seconds;
      }),
      Effect.andThen(arrival),
    );
  });

/** @stability experimental */
export const moveTo = (media: HTMLMediaElement, seconds: number): Effect.Effect<void> =>
  pipe(
    loaded(media),
    Effect.andThen(sought(media, seconds)),
    Effect.timeoutOption(SEEK_LIMIT),
    Effect.asVoid,
  );

/** @stability experimental */
export const run = (media: HTMLMediaElement): Effect.Effect<void> =>
  pipe(
    Effect.tryPromise({ try: () => media.play(), catch: (cause) => MediaRefused.make({ cause }) }),
    Effect.ignore,
  );

/** @stability experimental */
export const halt = ({ picture, voice }: MediaDeck): Effect.Effect<void> =>
  Effect.sync(() => {
    picture.pause();
    voice.pause();
  });

/** @stability experimental */
export const secondsOf = (ms: number): number => ms / SECOND_MS;

const remainingMs = ({ picture, voice }: MediaDeck, { startMs, endMs }: AnyTake): number => {
  if (isBroken(picture)) {
    return endMs - startMs - voice.currentTime * SECOND_MS;
  }
  return endMs - picture.currentTime * SECOND_MS;
};

/** @stability experimental */
export const untilEnd = (deck: MediaDeck, take: AnyTake): Effect.Effect<void> =>
  pipe(
    Effect.suspend(() => {
      const left = remainingMs(deck, take);
      return pipe(Effect.sleep(Num.max(SHORTEST_WAIT_MS, left)), Effect.as(left));
    }),
    Effect.repeat({ schedule: Schedule.forever, until: () => remainingMs(deck, take) <= ZERO }),
    Effect.asVoid,
  );

/** @stability experimental */
export const mute = (deck: MediaDeck, { isPure, startMs }: AnyTake): Effect.Effect<void> =>
  Effect.sync(() => {
    const { picture, voice } = deck;
    if (isPure && voice.muted && !picture.paused) {
      voice.currentTime = Num.max(ZERO, picture.currentTime - secondsOf(startMs));
    }
    picture.muted = isPure;
    voice.muted = !isPure;
  });

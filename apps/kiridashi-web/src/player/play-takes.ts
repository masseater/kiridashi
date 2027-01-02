import { ZERO } from "@kiridashi/studio-schema";
import { Effect, Option, Stream, pipe } from "effect";
import { Mount } from "effect/ui";

import { deckIn, halt, moveTo, mute, run, secondsOf, untilEnd } from "./media-deck.ts";
import type { MediaDeck } from "./media-deck.ts";
import { Take, isSameTake } from "./take.ts";
import type { AnyTake } from "./take.ts";

/** @hime5 kiridashi-web.player.together */
const TOGETHER = { concurrency: "unbounded", discard: true } as const;

const cue = ({ picture, voice }: MediaDeck, { startMs }: AnyTake): Effect.Effect<void> =>
  pipe(
    moveTo(picture, secondsOf(startMs)),
    Effect.zip(moveTo(voice, ZERO), { concurrent: true }),
    Effect.asVoid,
  );

const played = (deck: MediaDeck, take: AnyTake): Stream.Stream<string> => {
  const started = Effect.all([run(deck.picture), run(deck.voice)], TOGETHER);
  const play = pipe(
    halt(deck),
    Effect.andThen(cue(deck, take)),
    Effect.andThen(started),
    Effect.andThen(untilEnd(deck, take)),
    Effect.ensuring(halt(deck)),
    Effect.as(take.lineId),
  );
  if (take.isPlaying) {
    return Stream.fromEffect(play);
  }
  return pipe(halt(deck), Effect.andThen(cue(deck, take)), Stream.fromEffectDrain);
};

const performed = (deck: MediaDeck, takes: Stream.Stream<AnyTake>): Stream.Stream<string> =>
  pipe(
    takes,
    Stream.tap((take) =>
      Effect.sync(() => {
        mute(deck, take);
      }),
    ),
    Stream.changesWith(isSameTake),
    Stream.switchMap((take) => played(deck, take)),
  );

/**
 * @hime5 kiridashi-web.player.play-takes
 * @stability experimental
 */
export const PlayTakes = Mount.makeStream(
  "PlayTakes",
  { args: Take.fields },
  (stage: HTMLElement, _args, takes) =>
    pipe(
      deckIn(stage),
      Option.match({
        onNone: () => Stream.empty,
        onSome: (deck) => performed(deck, takes),
      }),
    ),
);

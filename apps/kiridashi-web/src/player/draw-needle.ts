import { ZERO } from "@kiridashi/studio-schema";
import { themeColors } from "@r_masseater/plover/ui";
import { Effect, Option, Queue, Schema, Stream, pipe } from "effect";
import { Component, Mount } from "effect/ui";

/** @hime5 kiridashi-web.player.needle-width */
const NEEDLE_WIDTH = 4;

/** @hime5 kiridashi-web.player.second-ms */
const SECOND_MS = 1000;

/** @hime5 kiridashi-web.player.moving-events */
const MOVING_EVENTS = ["play", "seeked"] as const;

/** @hime5 kiridashi-web.player.needle-args */
const NeedleArgs = Schema.Struct({ clipStartMs: Schema.Finite, clipEndMs: Schema.Finite });

type Needle = typeof NeedleArgs.Type;

const drawNeedle = (
  canvas: HTMLCanvasElement,
  picture: HTMLVideoElement,
  needle: Needle,
): Effect.Effect<void> =>
  Effect.sync(() => {
    const { clipStartMs, clipEndMs } = needle;
    const played = (picture.currentTime * SECOND_MS - clipStartMs) / (clipEndMs - clipStartMs);
    pipe(
      Option.fromNullOr(canvas.getContext("2d")),
      Option.map((pen) => {
        pen.clearRect(ZERO, ZERO, canvas.width, canvas.height);
        pen.fillStyle = themeColors(canvas).colors.primary;
        pen.fillRect(played * (canvas.width - NEEDLE_WIDTH), ZERO, NEEDLE_WIDTH, canvas.height);
        return pen;
      }),
    );
  });

const nextFrame: Effect.Effect<void> = Effect.callback((resume) => {
  const frame = requestAnimationFrame(() => {
    resume(Effect.void);
  });
  return Effect.sync(() => {
    cancelAnimationFrame(frame);
  });
});

const told =
  (queue: Queue.Enqueue<string>) =>
  ({ type }: Event): void => {
    Queue.offerUnsafe(queue, type);
  };

const movements = (picture: HTMLVideoElement): Stream.Stream<string> =>
  Stream.callback<string>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const stop = new AbortController();
        const tell = told(queue);
        const [play, seeked] = MOVING_EVENTS;
        picture.addEventListener(play, tell, { signal: stop.signal });
        picture.addEventListener(seeked, tell, { signal: stop.signal });
        return stop;
      }),
      (stop) =>
        Effect.sync(() => {
          stop.abort();
        }),
    ),
  );

const followed = (
  canvas: HTMLCanvasElement,
  picture: HTMLVideoElement,
  needle: Needle,
): Stream.Stream<never> => {
  const frame = drawNeedle(canvas, picture, needle);
  const untilPaused = pipe(
    nextFrame,
    Effect.andThen(frame),
    Effect.repeat({ until: () => picture.paused }),
  );
  return pipe(
    movements(picture),
    Stream.switchMap(() => Stream.fromEffectDrain(untilPaused)),
  );
};

/**
 * @hime5 kiridashi-web.player.draw-needle
 * @stability experimental
 */
export const DrawNeedle = Mount.make(
  "DrawNeedle",
  { args: NeedleArgs.fields },
  (canvas: HTMLCanvasElement, _needle, needles) =>
    pipe(
      Option.fromNullOr(canvas.ownerDocument.querySelector("video")),
      Option.match({
        onNone: () => Stream.empty,
        onSome: (picture) =>
          pipe(
            needles,
            Stream.switchMap((needle) => followed(canvas, picture, needle)),
          ),
      }),
      Stream.runDrain,
      Effect.as(Component.noop),
    ),
);

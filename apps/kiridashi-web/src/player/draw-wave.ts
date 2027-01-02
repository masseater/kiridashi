import { ONE, TWO, ZERO } from "@kiridashi/studio-schema";
import { themeColors } from "@r_masseater/plover/ui";
import { Array as Arr, Effect, Number as Num, Schema, Stream, pipe } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { Component, Mount } from "effect/ui";

import { MediaRefused } from "./media-refused.ts";

/** @hime5 kiridashi-web.player.bar-width */
const BAR_WIDTH = 3;

/** @hime5 kiridashi-web.player.bar-pitch */
const BAR_PITCH = 5;

/** @hime5 kiridashi-web.player.quietest-bar */
const QUIETEST_BAR = 2;

/** @hime5 kiridashi-web.player.headroom */
const HEADROOM = 0.92;

/** @hime5 kiridashi-web.player.decoding-rate */
const DECODING_RATE = 44_100;

/** @hime5 kiridashi-web.player.wave-args */
const WaveArgs = Schema.Struct({
  url: Schema.String,
  clipStartMs: Schema.Finite,
  clipEndMs: Schema.Finite,
  voiceStartMs: Schema.Finite,
  voiceEndMs: Schema.Finite,
});

type Wave = typeof WaveArgs.Type;

const samplesAt = (url: string): Effect.Effect<Float32Array, never, HttpClient.HttpClient> =>
  pipe(
    HttpClient.get(url),
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap(({ arrayBuffer }) => arrayBuffer),
    Effect.flatMap((bytes) =>
      Effect.tryPromise({
        try: () => new OfflineAudioContext(ONE, ONE, DECODING_RATE).decodeAudioData(bytes),
        catch: (cause) => MediaRefused.make({ cause }),
      }),
    ),
    Effect.map((audio) => audio.getChannelData(ZERO)),
    Effect.tapError((refusal) => Effect.logWarning("波形の音を読めない", refusal)),
    Effect.orElseSucceed(() => new Float32Array()),
  );

const loudnessIn = (samples: Float32Array): number =>
  Num.max(Math.max(ZERO, ...samples), -Math.min(ZERO, ...samples));

const peaksOf = (samples: Float32Array, count: number): readonly number[] => {
  const width = samples.length / count;
  const peaks = Arr.makeBy(count, (at) => {
    const start = Math.floor(at * width);
    const end = Math.max(start + ONE, Math.floor(start + width));
    return loudnessIn(samples.subarray(start, end));
  });
  const loudest = Math.max(Number.EPSILON, ...peaks);
  return pipe(
    peaks,
    Arr.map((peak) => peak / loudest),
  );
};

const barsIn = (width: number): number => Math.floor(width / BAR_PITCH);

const barAt = (at: number, peak: number, height: number): string => {
  const tall = Num.max(QUIETEST_BAR, peak * height * HEADROOM);
  return `M${at * BAR_PITCH} ${(height - tall) / TWO}h${BAR_WIDTH}v${tall}h-${BAR_WIDTH}z`;
};

const shapeOf = (height: number, peaks: readonly number[]): Path2D => {
  const bars = pipe(
    peaks,
    Arr.map((peak, at) => barAt(at, peak, height)),
    Arr.join(""),
  );
  return new Path2D(bars);
};

/** @hime5 kiridashi-web.player.ink */
type Ink = Readonly<{ ground: string; bars: string }>;

const paint = (pen: CanvasRenderingContext2D, shape: Path2D, ink: Ink): void => {
  const { width, height } = pen.canvas;
  pen.fillStyle = ink.ground;
  pen.fillRect(ZERO, ZERO, width, height);
  pen.fillStyle = ink.bars;
  pen.fill(shape);
};

/** @hime5 kiridashi-web.player.box */
type Box = readonly [left: number, top: number, wide: number, tall: number];

const voiceBox = ({ width, height }: HTMLCanvasElement, wave: Wave): Box => {
  const scale = width / (wave.clipEndMs - wave.clipStartMs);
  const left = (wave.voiceStartMs - wave.clipStartMs) * scale;
  const wide = (wave.voiceEndMs - wave.voiceStartMs) * scale;
  return [left, ZERO, wide, height];
};

const draw = (pen: CanvasRenderingContext2D, wave: Wave, samples: Float32Array): void => {
  const { colors } = themeColors(pen.canvas);
  const { width, height } = pen.canvas;
  const shape = shapeOf(height, peaksOf(samples, barsIn(width)));
  paint(pen, shape, { ground: colors.muted, bars: colors["muted-fg"] });
  pen.save();
  pen.beginPath();
  pen.rect(...voiceBox(pen.canvas, wave));
  pen.clip();
  paint(pen, shape, { ground: colors.bg, bars: colors.fg });
  pen.restore();
};

const drawn = (
  canvas: HTMLCanvasElement,
  wave: Wave,
): Effect.Effect<void, never, HttpClient.HttpClient> =>
  pipe(
    samplesAt(wave.url),
    Effect.tap((samples) =>
      Effect.sync(() => {
        const pen = canvas.getContext("2d");
        if (!(pen instanceof CanvasRenderingContext2D)) {
          return;
        }
        pen.clearRect(ZERO, ZERO, canvas.width, canvas.height);
        if (samples.length > ZERO) {
          draw(pen, wave, samples);
        }
      }),
    ),
    Effect.asVoid,
  );

/**
 * @hime5 kiridashi-web.player.draw-wave
 * @stability experimental
 */
export const DrawWave = Mount.make(
  "DrawWave",
  { args: WaveArgs.fields },
  (canvas: HTMLCanvasElement, _wave, waves) =>
    pipe(
      waves,
      Stream.switchMap((wave) => Stream.fromEffectDrain(drawn(canvas, wave))),
      Stream.runDrain,
      Effect.as(Component.noop),
    ),
);

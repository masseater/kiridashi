import { ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Context, Effect, Layer, Stream, pipe } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import { LedgerError } from "#/ledger-error.ts";

import { tileFilter } from "./avatar-tile.ts";

/** @hime5 kiridashi.pipeline.excerpt */
export type Excerpt = Readonly<{
  source: string;
  startMs: number;
  endMs: number;
  target: string;
}>;

/** @hime5 kiridashi.pipeline.avatar-tile */
export type AvatarTile = Readonly<{ images: readonly string[]; target: string }>;

export class MediaTools extends Context.Service<
  MediaTools,
  {
    readonly cutFlac: (excerpt: Excerpt) => Effect.Effect<void, LedgerError>;
    readonly tileAvatars: (tile: AvatarTile) => Effect.Effect<void, LedgerError>;
  }
>()("@kiridashi/server/pipeline/media-tools/MediaTools") {}

/** @hime5 kiridashi.pipeline.ms-per-second */
const MS_PER_SECOND = 1000;

const seconds = (ms: number): string => String(ms / MS_PER_SECOND);

const ffmpeg = Effect.fn(
  function* ffmpeg(given: readonly string[]) {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const child = yield* spawner.spawn(
      ChildProcess.make("ffmpeg", ["-hide_banner", "-nostdin", "-v", "error", "-y", ...given], {
        stdin: "ignore",
        stdout: "ignore",
        killSignal: "SIGKILL",
        windowsHide: true,
      }),
    );
    const log = yield* pipe(child.stderr, Stream.decodeText(), Stream.mkString);
    const exitCode = yield* child.exitCode;
    if (exitCode !== ZERO) {
      return yield* LedgerError.make({ message: `ffmpeg が失敗した: ${log}` });
    }
    return yield* Effect.void;
  },
  Effect.scoped,
  Effect.mapError(({ message }) => LedgerError.make({ message })),
);

const inputsOf = (images: readonly string[]): readonly string[] =>
  pipe(
    images,
    Arr.flatMap((image) => ["-i", image]),
  );

/**
 * @hime5 kiridashi.pipeline.media-tools-layer
 * @stability unstable
 */
export const MediaToolsLive = Layer.effect(
  MediaTools,
  Effect.gen(function* MediaToolsLive() {
    const context = yield* Effect.context<ChildProcessSpawner.ChildProcessSpawner>();
    return {
      cutFlac: ({ source, startMs, endMs, target }: Excerpt): Effect.Effect<void, LedgerError> => {
        const range = ["-ss", seconds(startMs), "-t", seconds(endMs - startMs)];
        return pipe(
          ffmpeg([...range, "-i", source, "-c:a", "flac", "-f", "flac", target]),
          Effect.provide(context),
        );
      },
      tileAvatars: ({ images, target }: AvatarTile): Effect.Effect<void, LedgerError> => {
        const filter = tileFilter(Arr.length(images));
        const output = ["-frames:v", "1", "-c:v", "libwebp", "-f", "webp", target];
        return pipe(
          ffmpeg([...inputsOf(images), "-filter_complex", filter, ...output]),
          Effect.provide(context),
        );
      },
    };
  }),
);

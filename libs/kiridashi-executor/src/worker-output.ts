import { WorkerStdoutEvent } from "@kiridashi/studio-schema";
import { Match, Option, Schema, Stream, String as Str, pipe } from "effect";
import type { Effect } from "effect";

import type { ProgressListener } from "./stage-executor.ts";

/** @hime5 kiridashi.executor.out-of-memory-mark */
const OUT_OF_MEMORY_MARK = "CUDA_ERROR_OUT_OF_MEMORY";

/** @hime5 kiridashi.executor.out-of-memory-exit */
const OUT_OF_MEMORY_EXIT = 86;

/** @hime5 kiridashi.executor.complete-percent */
const COMPLETE_PERCENT = 100;

/** @hime5 kiridashi.executor.event-line */
const EventLine = Schema.fromJsonString(WorkerStdoutEvent);

/** @hime5 kiridashi.executor.parse-event */
const parseEvent = Schema.decodeUnknownOption(EventLine);

export const isOutOfMemory = (exitCode: number, log: string): boolean =>
  exitCode === OUT_OF_MEMORY_EXIT || Str.includes(OUT_OF_MEMORY_MARK)(log);

export const lastResult = <Err, Req>(
  lines: Stream.Stream<string, Err, Req>,
  onProgress: ProgressListener,
): Effect.Effect<Option.Option<unknown>, Err, Req> =>
  pipe(
    lines,
    Stream.map((line) => parseEvent(line)),
    Stream.filter(Option.isSome),
    Stream.map(({ value }) => value),
    Stream.tap((event) =>
      Match.value(event).pipe(
        Match.discriminatorsExhaustive("type")({
          progress: ({ percent, detail }) => onProgress(percent, detail),
          result: () => onProgress(COMPLETE_PERCENT, ""),
        }),
      ),
    ),
    Stream.runFold(Option.none<unknown>, (found, event) =>
      Match.value(event).pipe(
        Match.discriminatorsExhaustive("type")({
          progress: () => found,
          result: ({ payload }) => Option.some(payload),
        }),
      ),
    ),
  );

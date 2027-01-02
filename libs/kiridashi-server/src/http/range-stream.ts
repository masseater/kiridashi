import { ONE, ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, FileSystem, Option, String as Str, pipe } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

/** @hime5 kiridashi.http.single-range */
const SINGLE_RANGE = /^bytes=(?<start>\d*)-(?<end>\d*)$/u;

/** @hime5 kiridashi.http.partial-content */
const PARTIAL_CONTENT = 206;

/** @hime5 kiridashi.http.range-not-satisfiable */
const RANGE_NOT_SATISFIABLE = 416;

/** @hime5 kiridashi.http.byte-range */
export type ByteRange = Readonly<{ start: number; end: number }>;

/** @hime5 kiridashi.http.served-file */
type ServedFile = Readonly<{
  path: string;
  contentType: string;
  headers: Readonly<Record<string, string>>;
}>;

const rangeFrom = (start: string, end: string, size: number): ByteRange => {
  if (Str.isEmpty(start)) {
    return { start: Math.max(size - Number(end), ZERO), end: size - ONE };
  }
  if (Str.isEmpty(end)) {
    return { start: Number(start), end: size - ONE };
  }
  return { start: Number(start), end: Math.min(Number(end), size - ONE) };
};

export const byteRangeOf = (header: string, size: number): Option.Option<ByteRange> =>
  pipe(
    header,
    Str.trim,
    Str.match(SINGLE_RANGE),
    Option.map(([, start = "", end = ""]) => [start, end] as const),
    Option.filter((bounds) => pipe(bounds, Arr.some(Str.isNonEmpty))),
    Option.map(([start, end]) => rangeFrom(start, end, size)),
  );

const fileResponse = Effect.fn(function* fileResponse(
  { path, contentType, headers }: ServedFile,
  size: number,
  range: Option.Option<ByteRange>,
) {
  const given = { contentType, headers: { ...headers, "accept-ranges": "bytes" } };
  if (Option.isNone(range)) {
    return yield* HttpServerResponse.file(path, given);
  }
  const { start, end } = range.value;
  if (start > end) {
    return HttpServerResponse.empty({
      status: RANGE_NOT_SATISFIABLE,
      headers: { "content-range": `bytes */${String(size)}` },
    });
  }
  return yield* HttpServerResponse.file(path, {
    contentType,
    status: PARTIAL_CONTENT,
    offset: start,
    bytesToRead: end - start + ONE,
    headers: {
      ...given.headers,
      "content-range": `bytes ${String(start)}-${String(end)}/${String(size)}`,
    },
  });
});

/** @stability unstable */
export const serveFile = Effect.fn(function* serveFile(file: ServedFile) {
  const fs = yield* FileSystem.FileSystem;
  const request = yield* HttpServerRequest.HttpServerRequest;
  const { size } = yield* fs.stat(file.path);
  const byteLength = Number(size);
  const range = pipe(
    Option.fromNullishOr(request.headers["range"]),
    Option.filter(() => !("if-range" in request.headers)),
    Option.flatMap((header) => byteRangeOf(header, byteLength)),
  );
  return yield* fileResponse(file, byteLength, range);
});

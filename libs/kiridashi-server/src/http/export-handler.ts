import { ExportZipRequest } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, FileSystem, Stream, String as Str, pipe } from "effect";
import { Zip } from "effect/encoding";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { existingLines } from "#/commands/index.ts";
import type { Utterance } from "#/db/index.ts";

import { exportedFile } from "./clip-files.ts";
import { attachment, nameLine } from "./export-names.ts";
import { scriptLine } from "./export-script.ts";

const entriesOf = Effect.fn(function* entriesOf(
  line: Utterance,
  { format, includeScript }: typeof ExportZipRequest.Type,
) {
  const fs = yield* FileSystem.FileSystem;
  const file = yield* exportedFile(line, format);
  const named = yield* nameLine(line, format);
  const { size } = yield* fs.stat(file);
  const entryPath = `${named.path.folder}/${named.path.file}`;
  const clip = Zip.fileStream(entryPath, fs.stream(file), { method: "Store", size: Number(size) });
  if (!includeScript) {
    return [clip];
  }
  const script = yield* scriptLine(line, named);
  return [clip, Zip.file(pipe(entryPath, Str.replace(/\.\w+$/u, ".jsonl")), script)];
});

/**
 * @hime5 kiridashi.http.export-zip
 * @stability unstable
 */
export const exportZip = Effect.gen(function* exportZip() {
  const request = yield* HttpServerRequest.schemaBodyJson(ExportZipRequest);
  const lines = yield* existingLines(request.utteranceIds);
  const context = yield* Effect.context<Effect.Services<ReturnType<typeof entriesOf>>>();
  const archive = pipe(
    Stream.fromIterable(lines),
    Stream.mapEffect((line) => entriesOf(line, request)),
    Stream.flattenIterable,
    Stream.pipeThroughChannel(Zip.encode()),
    Stream.provideContext(context),
  );
  const filename = `kiridashi_${String(Arr.length(lines))}.zip`;
  return HttpServerResponse.stream(archive, {
    contentType: "application/zip",
    headers: {
      "cache-control": "no-store",
      "content-disposition": attachment(filename),
    },
  });
});

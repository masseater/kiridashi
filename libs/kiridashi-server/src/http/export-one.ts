import { ExportZipRequest, UtteranceId } from "@kiridashi/studio-schema";
import { Effect, Schema } from "effect";
import { HttpRouter } from "effect/http";

import { existingLines } from "#/commands/index.ts";

import { exportedFile } from "./clip-files.ts";
import { attachment, nameLine } from "./export-names.ts";
import { serveFile } from "./range-stream.ts";

/** @hime5 kiridashi.http.content-type-of */
const CONTENT_TYPE_OF = { vocal_wav: "audio/wav", video_mp4: "video/mp4" } as const;

/** @hime5 kiridashi.http.export-query */
const ExportQuery = Schema.Struct({
  utteranceId: UtteranceId,
  format: ExportZipRequest.fields.format,
});

/**
 * @hime5 kiridashi.http.export-one
 * @stability unstable
 */
export const exportOne = Effect.gen(function* exportOne() {
  const { utteranceId, format } = yield* HttpRouter.schemaParams(ExportQuery);
  const [line] = yield* existingLines([utteranceId]);
  const file = yield* exportedFile(line, format);
  const { path } = yield* nameLine(line, format);
  return yield* serveFile({
    path: file,
    contentType: CONTENT_TYPE_OF[format],
    headers: {
      "cache-control": "no-store",
      "content-disposition": attachment(`${path.folder}_${path.file}`),
    },
  });
});

import { ExportZipRequest } from "@kiridashi/studio-schema";
import { withHttpClient } from "@r_masseater/plover";
import { Effect, Schema, pipe } from "effect";
import { Command } from "effect/ui";
import { HtmlFiles } from "effect/ui/html";

import { ApiFailed } from "./api-failed.ts";
import { postJson } from "./call-api.ts";

/** @hime5 kiridashi-web.api.zip-type */
const ZIP_TYPE = { type: "application/zip" } as const;

/** @hime5 kiridashi-web.api.post-zip */
const postZip = postJson(ExportZipRequest, "/api/export/zip");

const unread = (): ApiFailed => ApiFailed.make({ message: "ZIP を受け取れませんでした" });

/** @hime5 kiridashi-web.api.zip-args */
type ZipArgs = typeof ExportZipRequest.Type & Readonly<{ fileName: string }>;

/** @stability experimental */
export class SaveZip extends Command.Service<SaveZip>()("kiridashi/SaveZip", {
  args: { ...ExportZipRequest.fields, fileName: Schema.NonEmptyString },
  error: ApiFailed,
}) {}

/**
 * @hime5 kiridashi-web.api.save-zip-live
 * @stability experimental
 */
export const saveZipLive = SaveZip.toLayer(
  withHttpClient(({ fileName, ...request }: ZipArgs) =>
    pipe(
      postZip(request),
      Effect.flatMap(({ arrayBuffer }) => pipe(arrayBuffer, Effect.mapError(unread))),
      Effect.flatMap((bytes) => HtmlFiles.download(new File([bytes], fileName, ZIP_TYPE))),
    ),
  ),
);

import { AvatarBlobId, UtteranceId, VideoId } from "@kiridashi/studio-schema";
import { Effect, Layer, Option, Schema, pipe } from "effect";
import { HttpRouter, Mime } from "effect/http";

import { existingLines } from "#/commands/index.ts";
import { findVideo } from "#/db/index.ts";
import { Blob, pathOfBlob } from "#/storage/index.ts";

import { answering } from "./answering.ts";
import { vocalFile } from "./clip-files.ts";
import { serveFile } from "./range-stream.ts";

/** @hime5 kiridashi.http.immutable */
const IMMUTABLE = { "cache-control": "private, max-age=31536000, immutable" } as const;

/** @hime5 kiridashi.http.revalidated */
const REVALIDATED = { "cache-control": "no-cache" } as const;

/** @hime5 kiridashi.http.utterance-path */
const UtterancePath = Schema.Struct({ utteranceId: UtteranceId });

/** @hime5 kiridashi-server.http.media-routes.stream-video */
const streamVideo = Effect.gen(function* streamVideo() {
  const { videoId } = yield* HttpRouter.schemaPathParams(Schema.Struct({ videoId: VideoId }));
  const { sourcePath } = yield* findVideo(videoId);
  const contentType = pipe(
    Mime.getType(sourcePath),
    Option.getOrElse(() => "video/mp4"),
  );
  return yield* serveFile({ path: sourcePath, contentType, headers: REVALIDATED });
});

/** @hime5 kiridashi-server.http.media-routes.vocal */
const vocal = Effect.gen(function* vocal() {
  const { utteranceId } = yield* HttpRouter.schemaPathParams(UtterancePath);
  const [line] = yield* existingLines([utteranceId]);
  const path = yield* vocalFile(line);
  return yield* serveFile({ path, contentType: "audio/wav", headers: IMMUTABLE });
});

/** @hime5 kiridashi-server.http.media-routes.thumb */
const thumb = Effect.gen(function* thumb() {
  const { utteranceId } = yield* HttpRouter.schemaPathParams(UtterancePath);
  const path = yield* pathOfBlob(Blob.Thumb({ utteranceId }));
  return yield* serveFile({ path, contentType: "image/webp", headers: IMMUTABLE });
});

/** @hime5 kiridashi-server.http.media-routes.avatar */
const avatar = Effect.gen(function* avatar() {
  const { avatarBlobId } = yield* HttpRouter.schemaPathParams(
    Schema.Struct({ avatarBlobId: AvatarBlobId }),
  );
  const path = yield* pathOfBlob(Blob.Avatar({ avatarBlobId }));
  return yield* serveFile({ path, contentType: "image/webp", headers: IMMUTABLE });
});

/**
 * @hime5 kiridashi.http.media-routes
 * @stability unstable
 */
export const MediaRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/api/videos/:videoId/stream", answering(streamVideo)),
  HttpRouter.add("GET", "/api/utterances/:utteranceId/vocal", answering(vocal)),
  HttpRouter.add("GET", "/api/utterances/:utteranceId/thumb", answering(thumb)),
  HttpRouter.add("GET", "/api/avatars/:avatarBlobId", answering(avatar)),
);

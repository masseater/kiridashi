import { authStatus } from "@kiridashi/executor";
import {
  DroppedFile,
  LocatedFile,
  PipelineSseEvent,
  StudioCommand,
  StudioOverview,
  VideoId,
  VideoLedger,
} from "@kiridashi/studio-schema";
import { Effect, Layer, Schema, Stream, pipe } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { runCommand } from "#/commands/index.ts";
import {
  listCharacters,
  listUtterances,
  listVideos,
  readSettings,
  stageCounts,
} from "#/db/index.ts";
import { StudioEvents } from "#/pipeline/index.ts";

import { answering } from "./answering.ts";
import { locateFile } from "./locate-file.ts";

/** @hime5 kiridashi.http.no-store */
const NO_STORE = { headers: { "cache-control": "no-store" } } as const;

/** @hime5 kiridashi.http.keep-alive-interval */
const KEEP_ALIVE_INTERVAL = "15 seconds";

/** @hime5 kiridashi.http.keep-alive */
const KEEP_ALIVE = ": keep-alive\n\n";

/** @hime5 kiridashi-server.http.rpc-routes.overview */
const overview = Effect.gen(function* overview() {
  const videos = yield* listVideos;
  const summaries = yield* Effect.forEach(
    videos,
    (video) =>
      pipe(
        stageCounts(video.videoId),
        Effect.map((stages) => ({ video, stages })),
      ),
    { concurrency: 1 },
  );
  const settings = yield* readSettings;
  const colab = yield* authStatus;
  return yield* HttpServerResponse.schemaJson(StudioOverview)(
    { videos: summaries, settings, colab },
    NO_STORE,
  );
});

/** @hime5 kiridashi-server.http.rpc-routes.ledger */
const ledger = Effect.gen(function* ledger() {
  const { videoId } = yield* HttpRouter.schemaPathParams(Schema.Struct({ videoId: VideoId }));
  const characters = yield* listCharacters(videoId);
  const utterances = yield* listUtterances(videoId);
  return yield* HttpServerResponse.schemaJson(VideoLedger)({ characters, utterances }, NO_STORE);
});

/** @hime5 kiridashi-server.http.rpc-routes.command */
const command = Effect.gen(function* command() {
  const given = yield* HttpServerRequest.schemaBodyJson(StudioCommand);
  yield* runCommand(given);
  return HttpServerResponse.empty();
});

/** @hime5 kiridashi-server.http.rpc-routes.locate */
const locate = Effect.gen(function* locate() {
  const given = yield* HttpServerRequest.schemaBodyJson(DroppedFile);
  const located = yield* locateFile(given);
  return yield* HttpServerResponse.schemaJson(LocatedFile)(located, NO_STORE);
});

/** @hime5 kiridashi-server.http.rpc-routes.events */
const events = Effect.gen(function* events() {
  const { all } = yield* StudioEvents;
  const encode = pipe(PipelineSseEvent, Schema.fromJsonString, Schema.encodeEffect);
  const messages = pipe(
    all,
    Stream.mapEffect((event) => encode(event)),
    Stream.map((json) => `data: ${json}\n\n`),
  );
  const pulse = pipe(
    Stream.tick(KEEP_ALIVE_INTERVAL),
    Stream.map(() => KEEP_ALIVE),
  );
  return HttpServerResponse.stream(pipe(messages, Stream.merge(pulse), Stream.encodeText), {
    contentType: "text/event-stream",
    ...NO_STORE,
  });
});

/**
 * @hime5 kiridashi.http.rpc-routes
 * @stability unstable
 */
export const RpcRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/api/overview", answering(overview)),
  HttpRouter.add("GET", "/api/videos/:videoId/ledger", answering(ledger)),
  HttpRouter.add("GET", "/api/events", events),
  HttpRouter.add("POST", "/api/commands", answering(command)),
  HttpRouter.add("POST", "/api/locate", answering(locate)),
);

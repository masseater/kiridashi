import type { layer as NodeServicesLive } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import type { Vitest } from "@effect/vitest";
import { ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";
import type { Layer } from "effect";

import { FinishedStudio, FinishedStudioLive } from "./finished-studio.ts";
import { MOVIE } from "./imagined-movie.ts";
import { readLedger, send } from "./studio-client.ts";
import { MOVIE_BYTES } from "./studio-set.ts";

/** @hime5 kiridashi.testing.studio-routes.studio-tests */
type StudioTests = Vitest.MethodsNonLive<FinishedStudio | Layer.Success<typeof NodeServicesLive>>;

/** @hime5 kiridashi.http.test.stream-path */
const STREAM = `/api/videos/${MOVIE.videoId}/stream`;

/** @hime5 kiridashi.http.test.found */
const FOUND = '{"sourcePath":"movies/imagined.mp4"}';

/** @hime5 kiridashi.http.test.not-found */
const NOT_FOUND = '{"sourcePath":null}';

/** @hime5 kiridashi.http.test.forbidden */
const FORBIDDEN = 403;

const textOf = (response: Response): Effect.Effect<string> => Effect.promise(() => response.text());

const ranges = (it: StudioTests): void => {
  it.effect.each([
    { range: "bytes=2-5", status: 206, body: "2345", contentRange: "bytes 2-5/16" },
    { range: "bytes=10-", status: 206, body: "abcdef", contentRange: "bytes 10-15/16" },
    { range: "bytes=-3", status: 206, body: "def", contentRange: "bytes 13-15/16" },
    { range: "bytes=14-99", status: 206, body: "ef", contentRange: "bytes 14-15/16" },
    { range: "bytes=99-", status: 416, body: "", contentRange: "bytes */16" },
  ])(
    "元動画の $range だけを返す",
    Effect.fn(function* servesRange({ range, status, body, contentRange }) {
      const { get } = yield* FinishedStudio;
      const response = yield* get(STREAM, { range });
      const text = yield* textOf(response);

      expect(response.status).toBe(status);
      expect(text).toBe(body);
      expect(response.headers.get("content-range")).toBe(contentRange);
    }),
  );

  it.effect(
    "範囲の指定が無ければ全体を返し、範囲で読めることを知らせる",
    Effect.fn(function* servesWhole() {
      const { get } = yield* FinishedStudio;
      const response = yield* get(STREAM);
      const text = yield* textOf(response);

      expect(text).toBe(MOVIE_BYTES);
      expect(response.headers.get("accept-ranges")).toBe("bytes");
    }),
  );
};

const strangers = (it: StudioTests): void => {
  it.effect.each([{ host: "evil.example" }, { origin: "https://evil.example" }])(
    "よそのサイトからの要求 %o を断る",
    Effect.fn(function* refusesStrangers(headers) {
      const { get } = yield* FinishedStudio;
      const { status } = yield* get("/api/overview", headers);

      expect(status).toBe(FORBIDDEN);
    }),
  );
};

const exports = (it: StudioTests): void => {
  it.effect(
    "書き出すときだけ、いまのキャラ名とセリフを付ける",
    Effect.fn(function* namesExports() {
      const { post } = yield* FinishedStudio;
      const before = yield* readLedger;
      const line = yield* Effect.fromOption(Arr.head(before.utterances));
      const speaker = yield* pipe(
        before.characters,
        Arr.findFirst(({ characterId }) => characterId === line.characterId),
        Effect.fromOption,
      );
      yield* send({
        _tag: "RenameCharacter",
        characterId: speaker.characterId,
        name: "勇者/アキラ",
        isProvisionalName: false,
        personaNotes: "",
      });
      yield* send({
        _tag: "UpdateUtteranceTranscript",
        utteranceId: line.utteranceId,
        transcript: "行くぞ？",
      });
      const response = yield* post("/api/export/zip", {
        utteranceIds: [line.utteranceId],
        format: "video_mp4",
        includeScript: true,
      });
      const archive = yield* textOf(response);

      expect(archive).toContain("勇者 アキラ/0001_0000_行くぞ？.mp4");
      expect(archive).toContain("勇者 アキラ/0001_0000_行くぞ？.jsonl");
    }),
  );
};

const singleExport = (it: StudioTests): void => {
  it.effect(
    "1 本だけの書き出しにも動的な名前を付ける",
    Effect.fn(function* namesOne() {
      const { get } = yield* FinishedStudio;
      const { utterances } = yield* readLedger;
      const line = yield* Effect.fromOption(Arr.last(utterances));
      const response = yield* get(`/api/utterances/${line.utteranceId}/export?format=vocal_wav`);
      const name = yield* pipe(
        Option.fromNullishOr(response.headers.get("content-disposition")),
        Option.map(decodeURIComponent),
        Effect.fromOption,
      );

      expect(name).toContain("2000_");
      expect(pipe(name, Str.endsWith(".wav"))).toBe(true);
    }),
  );
};

const locating = (it: StudioTests): void => {
  it.effect.each([
    { name: "imagined.mp4", byteLength: MOVIE_BYTES.length, answer: FOUND },
    { name: "imagined.mp4", byteLength: ONE, answer: NOT_FOUND },
    { name: "../colab.key", byteLength: MOVIE_BYTES.length, answer: NOT_FOUND },
  ])(
    "落とされた $name を名前と大きさの両方で探す",
    Effect.fn(function* locates({ name, byteLength, answer }) {
      const { root, post } = yield* FinishedStudio;
      const response = yield* post("/api/locate", { name, byteLength });
      const text = yield* textOf(response);

      expect(pipe(text, Str.replace(`${root}/`, ""))).toBe(answer);
    }),
  );
};

layer(FinishedStudioLive, { excludeTestServices: true, timeout: "1 minute" })(
  "配信と書き出し",
  (it) => {
    ranges(it);
    locating(it);
    strangers(it);
    exports(it);
    singleExport(it);
  },
);

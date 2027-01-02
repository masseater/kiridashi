import { ONE, ZERO } from "@kiridashi/studio-schema";
import {
  Array as Arr,
  Clock,
  Effect,
  FileSystem,
  Option,
  Redacted,
  Ref,
  Schedule,
  Schema,
  Stream,
  String as Str,
  pipe,
} from "effect";
import { SecureRandom } from "effect/crypto";
import { Base64 } from "effect/encoding";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { Socket } from "effect/socket";

import { ColabError } from "./colab-error.ts";
import { getRuntime } from "./colab-rest-client.ts";

/** @hime5 kiridashi.colab.upload-piece-bytes */
const UPLOAD_PIECE_BYTES = 33_554_432;

/** @hime5 kiridashi.colab.last-piece */
const LAST_PIECE = -1;

/** @hime5 kiridashi.colab.connection-margin */
const CONNECTION_MARGIN = 300_000;

/** @hime5 kiridashi.colab.not-found */
const NOT_FOUND = 404;

/** @hime5 kiridashi.colab.transfer-retries */
const TRANSFER_RETRIES = 4;

/** @hime5 kiridashi.colab.transfer-retry */
const TRANSFER_RETRY = Schedule.exponential("1 second").pipe(
  Schedule.upTo({ times: TRANSFER_RETRIES }),
);

/** @hime5 kiridashi.colab.runtime-connection */
export type RuntimeConnection = Readonly<{
  url: string;
  token: Redacted.Redacted;
  expiresAt: number;
}>;

/** @hime5 kiridashi.colab.jupyter-runtime */
export type JupyterRuntime = Readonly<{
  runtimeId: string;
  connection: Ref.Ref<Option.Option<RuntimeConnection>>;
}>;

/** @hime5 kiridashi.colab.kernel */
const Kernel = Schema.Struct({ id: Schema.NonEmptyString });

/** @hime5 kiridashi.colab.reply-header */
const ReplyHeader = Schema.Struct({ msg_type: Schema.Literal("execute_reply") });

/** @hime5 kiridashi.colab.reply-content */
const ReplyContent = Schema.Struct({ status: Schema.String });

/** @hime5 kiridashi.colab.kernel-reply */
const KernelReply = Schema.Struct({ header: ReplyHeader, content: ReplyContent });

/** @hime5 kiridashi.colab.parse-reply */
const parseReply = Schema.decodeUnknownOption(Schema.fromJsonString(KernelReply));

/** @hime5 kiridashi.colab.encode-message */
const encodeMessage = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

const lost = ({ message }: { readonly message: string }): ColabError => ColabError.because(message);

const proxyHeaders = (token: Redacted.Redacted): Readonly<Record<string, string>> => ({
  "X-Colab-Runtime-Proxy-Token": Redacted.value(token),
});

const renewConnection = Effect.fn(function* renewConnection({
  runtimeId,
  connection,
}: JupyterRuntime) {
  const { connectionInfo } = yield* pipe(getRuntime(runtimeId), Effect.mapError(lost));
  const { url, token, expireTime } = yield* Effect.fromOption(
    Option.fromUndefinedOr(connectionInfo),
    () => ColabError.because("ランタイムに接続情報が無い"),
  );
  const renewed = { url, token, expiresAt: Date.parse(expireTime) };
  yield* Ref.set(connection, Option.some(renewed));
  return renewed;
});

const connectionOf = Effect.fn(function* connectionOf(runtime: JupyterRuntime) {
  const now = yield* Clock.currentTimeMillis;
  const saved = yield* Ref.get(runtime.connection);
  return yield* pipe(
    saved,
    Option.filter(({ expiresAt }) => expiresAt - CONNECTION_MARGIN > now),
    Option.match({ onNone: () => renewConnection(runtime), onSome: Effect.succeed }),
  );
});

const send = Effect.fn(function* send(
  runtime: JupyterRuntime,
  request: HttpClientRequest.HttpClientRequest,
) {
  const client = yield* HttpClient.HttpClient;
  const { url, token } = yield* connectionOf(runtime);
  const response = yield* pipe(
    request,
    HttpClientRequest.prependUrl(url),
    HttpClientRequest.setHeaders(proxyHeaders(token)),
    client.execute,
    Effect.mapError(lost),
  );
  if (response.status === NOT_FOUND) {
    return yield* ColabError.make({ message: `${request.url} が無い`, isMissing: true });
  }
  return yield* pipe(HttpClientResponse.filterStatusOk(response), Effect.mapError(lost));
});

const putContents = Effect.fn(function* putContents(
  runtime: JupyterRuntime,
  path: string,
  body: Readonly<Record<string, string | number>>,
) {
  const request = yield* pipe(
    HttpClientRequest.put(`/api/contents/${path}`),
    HttpClientRequest.bodyJson(body),
    Effect.mapError(lost),
  );
  yield* send(runtime, request);
}, Effect.retry(TRANSFER_RETRY));

/** @stability unstable */
export const makeDirectory = (
  runtime: JupyterRuntime,
  path: string,
): ReturnType<typeof putContents> => putContents(runtime, path, { type: "directory" });

/** @stability unstable */
export const uploadText = (
  runtime: JupyterRuntime,
  path: string,
  content: string,
): ReturnType<typeof putContents> =>
  putContents(runtime, path, { type: "file", format: "text", content });

const readPiece = Effect.fn(function* readPiece(localPath: string, index: number) {
  const fs = yield* FileSystem.FileSystem;
  return yield* pipe(
    fs.stream(localPath, {
      offset: index * UPLOAD_PIECE_BYTES,
      bytesToRead: UPLOAD_PIECE_BYTES,
    }),
    Stream.mkUint8Array,
    Effect.mapError(lost),
  );
});

const pieceNumber = (index: number, count: number): Readonly<Record<string, number>> => {
  if (count === ONE) {
    return {};
  }
  if (index === count - ONE) {
    return { chunk: LAST_PIECE };
  }
  return { chunk: index + ONE };
};

/** @stability unstable */
export const upload = Effect.fn(function* upload(
  runtime: JupyterRuntime,
  localPath: string,
  path: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const { size } = yield* pipe(fs.stat(localPath), Effect.mapError(lost));
  const count = Math.max(Math.ceil(Number(size) / UPLOAD_PIECE_BYTES), ONE);
  yield* Effect.forEach(
    Arr.range(ZERO, count - ONE),
    (index) =>
      pipe(
        readPiece(localPath, index),
        Effect.flatMap((piece) =>
          putContents(runtime, path, {
            type: "file",
            format: "base64",
            content: Base64.encode(piece),
            ...pieceNumber(index, count),
          }),
        ),
      ),
    { concurrency: 1, discard: true },
  );
});

/** @stability unstable */
export const readText = Effect.fn(function* readText(runtime: JupyterRuntime, path: string) {
  const response = yield* send(runtime, HttpClientRequest.get(`/files/${path}`));
  return yield* pipe(response.text, Effect.mapError(lost));
});

/** @stability unstable */
export const download = Effect.fn(function* download(
  runtime: JupyterRuntime,
  path: string,
  localPath: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const response = yield* send(runtime, HttpClientRequest.get(`/files/${path}`));
  yield* pipe(response.stream, Stream.run(fs.sink(localPath)), Effect.mapError(lost));
}, Effect.retry(TRANSFER_RETRY));

const startKernel = Effect.fn(function* startKernel(runtime: JupyterRuntime) {
  const request = yield* pipe(
    HttpClientRequest.post("/api/kernels"),
    HttpClientRequest.bodyJson({}),
    Effect.mapError(lost),
  );
  const response = yield* send(runtime, request);
  const { id } = yield* pipe(
    HttpClientResponse.schemaBodyJson(Kernel)(response),
    Effect.mapError(lost),
  );
  return id;
});

const executeRequest = (
  messageId: string,
  code: string,
): Readonly<Record<string, Schema.Json>> => ({
  header: {
    msg_id: messageId,
    msg_type: "execute_request",
    username: "kiridashi",
    session: messageId,
    version: "5.3",
  },
  parent_header: {},
  metadata: {},
  channel: "shell",
  content: {
    code,
    silent: false,
    store_history: false,
    user_expressions: {},
    allow_stdin: false,
    stop_on_error: true,
  },
});

const exchange = Effect.fn(function* exchange(runtime: JupyterRuntime, code: string) {
  const random = yield* SecureRandom.SecureRandom;
  const kernelId = yield* startKernel(runtime);
  const { url, token } = yield* connectionOf(runtime);
  const socket = yield* Socket.makeWebSocket(
    `${Str.replace("http", "ws")(url)}/api/kernels/${kernelId}/channels`,
    { headers: proxyHeaders(token) },
  );
  const pull = yield* Socket.readerString(socket);
  const writer = yield* socket.writer;
  const messageId = yield* random.uuidV4();
  const message = yield* encodeMessage(executeRequest(messageId, code));
  yield* writer.write(message);
  return yield* pipe(
    pull,
    Effect.map((messages) =>
      pipe(
        messages,
        Arr.findFirst((text) => parseReply(text)),
      ),
    ),
    Effect.repeat({ until: Option.isSome }),
    Effect.timeout("2 minutes"),
  );
}, Effect.scoped);

/** @stability unstable */
export const runInKernel = Effect.fn(function* runInKernel(runtime: JupyterRuntime, code: string) {
  const reply = yield* pipe(exchange(runtime, code), Effect.mapError(lost));
  if (!Option.exists(reply, ({ content }) => content.status === "ok")) {
    return yield* ColabError.because("ランタイムがコマンドを始められなかった");
  }
  return yield* Effect.void;
});

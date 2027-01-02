import type { ColabGpuTier } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Schedule, Schema, String as Str, pipe } from "effect";
import { SecureRandom } from "effect/crypto";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { ColabError } from "./colab-error.ts";
import { accessToken } from "./colab-oauth.ts";

/** @hime5 kiridashi.colab.service-root */
const SERVICE_ROOT = "https://colaboratory.googleapis.com/v1beta";

/** @hime5 kiridashi.colab.managed-prefix */
export const MANAGED_PREFIX = "kiridashi-managed-";

/** @hime5 kiridashi.colab.resource-prefix */
const RESOURCE_PREFIX = "runtimes/";

/** @hime5 kiridashi.colab.operation-poll */
const OPERATION_POLL = Schedule.spaced("3 seconds").pipe(Schedule.upTo({ duration: "10 minutes" }));

/** @hime5 kiridashi.colab.delete-attempts */
const DELETE_ATTEMPTS = 4;

/** @hime5 kiridashi.colab.delete-retry */
const DELETE_RETRY = Schedule.exponential("1 second").pipe(
  Schedule.upTo({ times: DELETE_ATTEMPTS }),
);

/** @hime5 kiridashi.colab.rpc-status */
const RpcStatus = Schema.Struct({ message: Schema.optionalKey(Schema.String) });

/** @hime5 kiridashi.colab.operation */
const Operation = Schema.Struct({
  name: Schema.NonEmptyString,
  done: Schema.optionalKey(Schema.Boolean),
  error: Schema.optionalKey(RpcStatus),
});

/** @hime5 kiridashi.colab.connection-info */
const ConnectionInfo = Schema.Struct({
  token: Schema.Redacted(Schema.NonEmptyString),
  url: Schema.NonEmptyString,
  expireTime: Schema.NonEmptyString,
});

/** @hime5 kiridashi.colab.runtime */
const ColabRuntime = Schema.Struct({
  name: Schema.NonEmptyString,
  connectionInfo: Schema.optionalKey(ConnectionInfo),
});

/** @hime5 kiridashi.colab.runtime-list */
const RuntimeList = Schema.Struct({
  runtimes: ColabRuntime.pipe(Schema.Array, Schema.optionalKey),
  nextPageToken: Schema.optionalKey(Schema.String),
});

const describe =
  (action: string) =>
  (error: { readonly message: string }): ColabError =>
    ColabError.because(`${action}: ${error.message}`);

const send = Effect.fn(function* send(request: HttpClientRequest.HttpClientRequest) {
  const client = yield* HttpClient.HttpClient;
  const token = yield* accessToken;
  const response = yield* client.execute(
    pipe(request, HttpClientRequest.acceptJson, HttpClientRequest.bearerToken(token)),
  );
  return yield* HttpClientResponse.filterStatusOk(response);
});

const finishOperation = Effect.fn(function* finishOperation(name: string) {
  const operation = yield* pipe(
    send(HttpClientRequest.get(`${SERVICE_ROOT}/${name}`)),
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Operation)),
    Effect.repeat({
      schedule: OPERATION_POLL,
      until: ({ done }) => done === true,
    }),
  );
  yield* pipe(
    Option.fromUndefinedOr(operation.error),
    Option.match({
      onNone: () => Effect.void,
      onSome: ({ message = "割り当てに失敗した" }) => Effect.fail(ColabError.because(message)),
    }),
  );
});

/** @stability unstable */
export const createRuntime = Effect.fn(
  function* createRuntime(runtimeId: string, accelerator: typeof ColabGpuTier.Type) {
    const random = yield* SecureRandom.SecureRandom;
    const operation = yield* pipe(
      HttpClientRequest.post(`${SERVICE_ROOT}/runtimes`),
      HttpClientRequest.setUrlParams({ requestId: yield* random.uuidV4(), runtimeId }),
      HttpClientRequest.bodyJson({
        runtimeSpec: { variant: "VARIANT_GPU", accelerator, shape: "SHAPE_STANDARD" },
      }),
      Effect.flatMap(send),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(Operation)),
    );
    yield* finishOperation(operation.name);
  },
  Effect.mapError(describe("ランタイムを割り当てられない")),
);

/** @stability unstable */
export const getRuntime = Effect.fn(
  function* getRuntime(runtimeId: string) {
    const response = yield* send(
      HttpClientRequest.get(`${SERVICE_ROOT}/${RESOURCE_PREFIX}${runtimeId}`),
    );
    return yield* HttpClientResponse.schemaBodyJson(ColabRuntime)(response);
  },
  Effect.mapError(describe("ランタイムに接続できない")),
);

const listPage = (
  pageToken: string,
): Effect.Effect<readonly string[], ColabError, Effect.Services<ReturnType<typeof send>>> =>
  Effect.gen(function* listPage_() {
    const { runtimes = [], nextPageToken = "" } = yield* pipe(
      HttpClientRequest.get(`${SERVICE_ROOT}/runtimes`),
      HttpClientRequest.setUrlParams({ pageToken }),
      send,
      Effect.flatMap(HttpClientResponse.schemaBodyJson(RuntimeList)),
      Effect.mapError(describe("ランタイムの一覧を読めない")),
    );
    const ids = pipe(
      runtimes,
      Arr.map(({ name }) => pipe(name, Str.replace(RESOURCE_PREFIX, ""))),
    );
    if (Str.isEmpty(nextPageToken)) {
      return ids;
    }
    return [...ids, ...(yield* listPage(nextPageToken))];
  });

/**
 * @stability unstable
 * @hime5 executor.colab-rest-client.list-runtimes
 */
export const listRuntimes = listPage("");

/** @stability unstable */
export const deleteRuntime = Effect.fn(
  function* deleteRuntime(runtimeId: string) {
    yield* pipe(
      HttpClientRequest.delete(`${SERVICE_ROOT}/${RESOURCE_PREFIX}${runtimeId}`),
      HttpClientRequest.setUrlParams({ allowMissing: true }),
      send,
    );
  },
  Effect.retry(DELETE_RETRY),
  Effect.mapError(describe("ランタイムを破棄できない")),
);

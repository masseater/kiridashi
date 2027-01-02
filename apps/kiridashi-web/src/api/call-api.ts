import { CommandRejection } from "@kiridashi/studio-schema";
import type { Schema } from "effect";
import { Effect, pipe } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { ApiFailed } from "./api-failed.ts";

/** @hime5 kiridashi-web.api.unprocessable */
const UNPROCESSABLE = 422;

/** @hime5 kiridashi-web.api.unreachable */
const UNREACHABLE = "kiridashi のサーバーから応答がありません";

const unreachable = (): ApiFailed => ApiFailed.make({ message: UNREACHABLE });

const refused = (
  response: HttpClientResponse.HttpClientResponse,
): Effect.Effect<never, ApiFailed> =>
  pipe(
    response,
    HttpClientResponse.schemaBodyJson(CommandRejection),
    Effect.mapError(unreachable),
    Effect.flatMap(({ message }) => Effect.fail(ApiFailed.make({ message }))),
  );

const accepted = (
  response: HttpClientResponse.HttpClientResponse,
): Effect.Effect<HttpClientResponse.HttpClientResponse, ApiFailed> => {
  if (response.status === UNPROCESSABLE) {
    return refused(response);
  }
  return pipe(response, HttpClientResponse.filterStatusOk, Effect.mapError(unreachable));
};

const execute = (
  request: HttpClientRequest.HttpClientRequest,
): Effect.Effect<HttpClientResponse.HttpClientResponse, ApiFailed, HttpClient.HttpClient> =>
  pipe(HttpClient.execute(request), Effect.mapError(unreachable), Effect.flatMap(accepted));

/** @stability experimental */
export const readJson = <Answer, Encoded>(
  schema: Schema.Codec<Answer, Encoded>,
  url: string,
): Effect.Effect<Answer, ApiFailed, HttpClient.HttpClient> => {
  const decode = HttpClientResponse.schemaBodyJson(schema);
  return pipe(
    HttpClientRequest.get(url),
    execute,
    Effect.flatMap((response) => pipe(decode(response), Effect.mapError(unreachable))),
  );
};

/** @stability experimental */
export const postJson = <Given, Encoded>(
  schema: Schema.Codec<Given, Encoded>,
  url: string,
): ((
  given: Given,
) => Effect.Effect<HttpClientResponse.HttpClientResponse, ApiFailed, HttpClient.HttpClient>) => {
  const withBody = HttpClientRequest.schemaBodyJson(schema);
  return (given) =>
    pipe(
      HttpClientRequest.post(url),
      withBody(given),
      Effect.mapError(unreachable),
      Effect.flatMap(execute),
    );
};

/** @stability experimental */
export const answerOf =
  <Answer, Encoded>(schema: Schema.Codec<Answer, Encoded>) =>
  (response: HttpClientResponse.HttpClientResponse): Effect.Effect<Answer, ApiFailed> =>
    pipe(response, HttpClientResponse.schemaBodyJson(schema), Effect.mapError(unreachable));

import { CommandRejection } from "@kiridashi/studio-schema";
import { Effect, pipe } from "effect";
import { HttpServerResponse } from "effect/http";

/** @hime5 kiridashi.http.unprocessable */
const UNPROCESSABLE = 422;

const refuse = ({
  message,
}: Readonly<{ message: string }>): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  pipe(
    HttpServerResponse.schemaJson(CommandRejection)({ message }, { status: UNPROCESSABLE }),
    Effect.orDie,
  );

/** @stability unstable */
export const answering = <Err extends Readonly<{ message: string }>, Req>(
  handler: Effect.Effect<HttpServerResponse.HttpServerResponse, Err, Req>,
): Effect.Effect<HttpServerResponse.HttpServerResponse, never, Req> =>
  pipe(handler, Effect.matchEffect({ onFailure: refuse, onSuccess: Effect.succeed }));

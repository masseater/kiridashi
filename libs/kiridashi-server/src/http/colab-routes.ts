import { finishSignIn, signInRequest } from "@kiridashi/executor";
import { Context, Effect, HashMap, Layer, Ref, Schema, pipe } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { LedgerError } from "#/ledger-error.ts";

import { answering } from "./answering.ts";

/** @hime5 kiridashi.http.callback-path */
const CALLBACK_PATH = "/api/colab/callback";

export class StudioOrigin extends Context.Service<StudioOrigin, string>()(
  "@kiridashi/server/http/colab-routes/StudioOrigin",
) {}

/** @hime5 kiridashi.http.found */
const FOUND = 302;

/** @hime5 kiridashi.http.pending-sign-ins */
type PendingSignIns = Ref.Ref<HashMap.HashMap<string, string>>;

/** @hime5 kiridashi.http.callback-query */
const CallbackQuery = Schema.Struct({
  state: Schema.NonEmptyString,
  code: Schema.NonEmptyString,
});

const signIn = Effect.fn(function* signIn(pending: PendingSignIns) {
  const origin = yield* StudioOrigin;
  const { query, state, verifier } = yield* signInRequest(`${origin}${CALLBACK_PATH}`);
  yield* Ref.update(pending, (signIns) => pipe(signIns, HashMap.set(state, verifier)));
  return HttpServerResponse.empty({
    status: FOUND,
    headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?${query}` },
  });
});

const finish = Effect.fn(function* finish(pending: PendingSignIns) {
  const origin = yield* StudioOrigin;
  const { state, code } = yield* HttpRouter.schemaParams(CallbackQuery);
  const signIns = yield* Ref.getAndUpdate(pending, HashMap.remove(state));
  const verifier = yield* pipe(HashMap.get(signIns, state), (found) =>
    Effect.fromOption(found, () =>
      LedgerError.make({ message: "このサインインは始まっていないか、もう使われた" }),
    ),
  );
  yield* finishSignIn({ code, verifier, redirectUri: `${origin}${CALLBACK_PATH}` });
  return HttpServerResponse.redirect("/");
});

/**
 * @hime5 kiridashi.http.colab-routes
 * @stability unstable
 */
export const ColabRoutes = Layer.unwrap(
  Effect.gen(function* ColabRoutes() {
    const pending = yield* Ref.make(HashMap.empty<string, string>());
    const starting = pipe(pending, signIn, answering);
    const finishing = pipe(pending, finish, answering);
    return Layer.mergeAll(
      HttpRouter.add("GET", "/api/colab/sign-in", starting),
      HttpRouter.add("GET", CALLBACK_PATH, finishing),
    );
  }),
);

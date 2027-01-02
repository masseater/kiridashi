import { COLAB_AUTH } from "@kiridashi/studio-schema";
import type { ColabAuthStatus } from "@kiridashi/studio-schema";
import { Clock, Duration, Effect, Option, Redacted, Schema, pipe } from "effect";
import { Digest, SecureRandom } from "effect/crypto";
import { Base64Url } from "effect/encoding";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

import { ColabError } from "./colab-error.ts";
import { ColabOAuthClient } from "./oauth-client.ts";
import { TokenVault } from "./token-vault.ts";
import type { OAuthTokens } from "./token-vault.ts";

/** @hime5 kiridashi.colab.token-endpoint */
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

/** @hime5 kiridashi.colab.scope */
const COLAB_SCOPE = "https://www.googleapis.com/auth/colaboratory";

/** @hime5 kiridashi.colab.verifier-bytes */
const VERIFIER_BYTES = 48;

/** @hime5 kiridashi.colab.refresh-margin */
const REFRESH_MARGIN = Duration.toMillis("2 minutes");

/** @hime5 kiridashi.colab.sign-in-request */
export type SignInRequest = Readonly<{ query: string; state: string; verifier: string }>;

/** @hime5 kiridashi.colab.sign-in-answer */
export type SignInAnswer = Readonly<{ code: string; verifier: string; redirectUri: string }>;

/** @hime5 kiridashi.colab.secret */
const Secret = Schema.NonEmptyString.pipe(Schema.Redacted);

/** @hime5 kiridashi.colab.token-response */
const TokenResponse = Schema.Struct({
  access_token: Secret,
  expires_in: Schema.Int,
  refresh_token: Schema.optionalKey(Secret),
});

/** @hime5 executor.colab-oauth.configured-client */
const configuredClient = Effect.gen(function* configuredClient() {
  const client = yield* ColabOAuthClient;
  return yield* Effect.fromOption(client, () =>
    ColabError.because("Google の OAuth クライアントが未設定"),
  );
});

const requestTokens = Effect.fn(function* requestTokens(fields: Readonly<Record<string, string>>) {
  const { clientId, clientSecret } = yield* configuredClient;
  const client = yield* HttpClient.HttpClient;
  const response = yield* pipe(
    HttpClientRequest.post(TOKEN_ENDPOINT),
    HttpClientRequest.bodyUrlParams({
      ...fields,
      client_id: clientId,
      client_secret: Redacted.value(clientSecret),
    }),
    client.execute,
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap(HttpClientResponse.schemaBodyJson(TokenResponse)),
    Effect.mapError(() => ColabError.because("Google がサインインを受け付けなかった")),
  );
  const now = yield* Clock.currentTimeMillis;
  return {
    response,
    expiresAt: now + Duration.toMillis(Duration.seconds(response.expires_in)),
  };
});

export const signInRequest = Effect.fn(function* signInRequest(redirectUri: string) {
  const { clientId } = yield* configuredClient;
  const random = yield* SecureRandom.SecureRandom;
  const digest = yield* Digest.Digest;
  const randomBytes = yield* random.randomBytes(VERIFIER_BYTES);
  const verifier = Base64Url.encode(randomBytes);
  const state = yield* random.uuidV4();
  const challenge = yield* digest.digest(Digest.sha256, new TextEncoder().encode(verifier));
  const query = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: COLAB_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: Base64Url.encode(challenge),
    code_challenge_method: "S256",
  });
  return {
    query: query.toString(),
    state,
    verifier,
  } satisfies SignInRequest;
});

export const finishSignIn = Effect.fn(function* finishSignIn({
  code,
  verifier,
  redirectUri,
}: SignInAnswer) {
  const vault = yield* TokenVault;
  const { response, expiresAt } = yield* requestTokens({
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
    redirect_uri: redirectUri,
  });
  const refreshToken = yield* Effect.fromOption(
    Option.fromUndefinedOr(response.refresh_token),
    () => ColabError.because("Google が更新用トークンを返さなかった"),
  );
  yield* vault.save({ accessToken: response.access_token, refreshToken, expiresAt });
});

const refresh = Effect.fn(function* refresh({ refreshToken }: typeof OAuthTokens.Type) {
  const vault = yield* TokenVault;
  const { response, expiresAt } = yield* requestTokens({
    grant_type: "refresh_token",
    refresh_token: Redacted.value(refreshToken),
  });
  const tokens = {
    accessToken: response.access_token,
    refreshToken: response.refresh_token ?? refreshToken,
    expiresAt,
  };
  yield* vault.save(tokens);
  return tokens.accessToken;
});

/**
 * @stability unstable
 * @hime5 executor.colab-oauth.access-token
 */
export const accessToken = Effect.gen(function* accessToken() {
  const vault = yield* TokenVault;
  const now = yield* Clock.currentTimeMillis;
  const tokens = yield* pipe(
    vault.load,
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.fail(ColabError.because("Colab にサインインしていない")),
        onSome: Effect.succeed,
      }),
    ),
  );
  if (tokens.expiresAt - REFRESH_MARGIN > now) {
    return tokens.accessToken;
  }
  return yield* refresh(tokens);
}).pipe(Effect.withSpan("kiridashi.colab.access-token"));

/** @hime5 executor.colab-oauth.auth-status */
export const authStatus = Effect.gen(function* authStatus() {
  const client = yield* ColabOAuthClient;
  const vault = yield* TokenVault;
  const tokens = yield* vault.load;
  if (Option.isNone(client)) {
    return "NOT_CONFIGURED" as const satisfies typeof ColabAuthStatus.Type;
  }
  return pipe(
    tokens,
    Option.match({
      onNone: (): typeof ColabAuthStatus.Type => COLAB_AUTH.signedOut,
      onSome: (): typeof ColabAuthStatus.Type => COLAB_AUTH.connected,
    }),
  );
});

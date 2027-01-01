import { Context, Schema } from "effect";
import type { Effect, Option } from "effect";

/** @hime5 kiridashi.colab.oauth-tokens */
export const OAuthTokens = Schema.Struct({
  accessToken: Schema.Redacted(Schema.NonEmptyString),
  refreshToken: Schema.Redacted(Schema.NonEmptyString),
  expiresAt: Schema.Int,
});

export class TokenVault extends Context.Service<
  TokenVault,
  {
    readonly load: Effect.Effect<Option.Option<typeof OAuthTokens.Type>>;
    readonly save: (tokens: typeof OAuthTokens.Type) => Effect.Effect<void>;
  }
>()("@kiridashi/executor/token-vault/TokenVault") {}

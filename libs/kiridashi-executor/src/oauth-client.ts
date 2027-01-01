import { Context } from "effect";
import type { Option, Redacted } from "effect";

/** @hime5 kiridashi.colab.oauth-client */
export type OAuthClient = Readonly<{
  clientId: string;
  clientSecret: Redacted.Redacted;
}>;

export class ColabOAuthClient extends Context.Service<
  ColabOAuthClient,
  Option.Option<OAuthClient>
>()("@kiridashi/executor/oauth-client/ColabOAuthClient") {}

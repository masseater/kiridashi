import { query } from "@anthropic-ai/claude-agent-sdk";
import type { Options, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { Context, Effect, Layer, Stream, pipe } from "effect";

import { ResolverError } from "./resolver-error.ts";

export class ClaudeSession extends Context.Service<
  ClaudeSession,
  {
    readonly messages: (
      prompt: string,
      options: Options,
    ) => Stream.Stream<SDKMessage, ResolverError>;
  }
>()("@kiridashi/resolver/claude-session/ClaudeSession") {}

const unreachable = (cause: unknown): ResolverError =>
  ResolverError.make({ message: `Claude を呼び出せない: ${String(cause)}` });

/** @hime5 resolver.claude-session.cancelled */
const cancelled = Effect.acquireRelease(
  Effect.sync(() => new AbortController()),
  (controller) =>
    Effect.sync(() => {
      controller.abort();
    }),
);

/** @hime5 kiridashi.resolver.claude-session-layer */
export const AgentSdkSession = Layer.succeed(ClaudeSession, {
  messages: (prompt, options) =>
    pipe(
      cancelled,
      Effect.map((abortController) =>
        Stream.fromAsyncIterable(
          query({ prompt, options: { ...options, abortController } }),
          unreachable,
        ),
      ),
      Stream.unwrap,
    ),
});

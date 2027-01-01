import type {
  McpSdkServerConfigWithInstance,
  Options,
  SDKMessage,
} from "@anthropic-ai/claude-agent-sdk";
import { Array as Arr, Effect, Option, Stream, pipe } from "effect";

import { ClaudeSession } from "./claude-session.ts";
import { ResolverError } from "./resolver-error.ts";
import type { ResolveScope } from "./resolver-ledger.ts";
import { resolverMcpServer } from "./resolver-mcp-tools.ts";

/** @hime5 kiridashi.resolver.allowed-mcp-wildcard */
export const RESOLVER_ALLOWED_TOOLS = ["mcp__resolver__*"] as const;

/** @hime5 kiridashi.resolver.max-turns */
const MAX_TURNS = 20;

export const resolverOptions = (
  systemPrompt: string,
  resolver: McpSdkServerConfigWithInstance,
): Options => ({
  systemPrompt,
  settingSources: [],
  tools: [],
  mcpServers: { resolver },
  allowedTools: [...RESOLVER_ALLOWED_TOOLS],
  permissionMode: "dontAsk",
  maxTurns: MAX_TURNS,
  persistSession: false,
});

const failureIn = (message: SDKMessage): Option.Option<string> => {
  if (message.type !== "result" || message.subtype === "error_max_turns" || !message.is_error) {
    return Option.none();
  }
  if (message.subtype === "success") {
    return Option.some(message.result);
  }
  return Option.some(pipe(message.errors, Arr.join("\n")));
};

/** @hime5 kiridashi.resolver.assignment */
export type Assignment = Readonly<{ scope: ResolveScope; systemPrompt: string; prompt: string }>;

export const askClaude = Effect.fn(function* askClaude({
  scope,
  systemPrompt,
  prompt,
}: Assignment) {
  const session = yield* ClaudeSession;
  const resolver = yield* resolverMcpServer(scope);
  const failure = yield* pipe(
    session.messages(prompt, resolverOptions(systemPrompt, resolver)),
    Stream.map(failureIn),
    Stream.filter(Option.isSome),
    Stream.runHead,
    Effect.map(Option.flatten),
  );
  if (Option.isSome(failure)) {
    return yield* ResolverError.make({ message: failure.value });
  }
  return yield* Effect.void;
});

import type { McpSdkServerConfigWithInstance, Options } from "@anthropic-ai/claude-agent-sdk";
import { Client } from "@modelcontextprotocol/sdk/client";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  Array as Arr,
  Context,
  Effect,
  Inspectable,
  Layer,
  MutableList,
  Option,
  Predicate,
  Stream,
  pipe,
} from "effect";

import { ClaudeSession } from "#/claude-session.ts";
import { ResolverError } from "#/resolver-error.ts";

/** @hime5 kiridashi.resolver.test.tool-call */
type ToolCall = Readonly<{ name: string; arguments: Readonly<Record<string, unknown>> }>;

/** @hime5 kiridashi.resolver.test.asked */
type Asked = Readonly<{ prompt: string; options: Options; answers: readonly string[] }>;

export class SessionLog extends Context.Service<SessionLog, MutableList.MutableList<Asked>>()(
  "@kiridashi/resolver/scripted-session/scripted-session/SessionLog",
) {}

const failed = (cause: unknown): ResolverError => ResolverError.make({ message: String(cause) });

export const connected = Effect.fn(function* connected(server: McpSdkServerConfigWithInstance) {
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "scripted", version: "1.0.0" });
  yield* Effect.tryPromise({ try: () => server.instance.connect(far), catch: failed });
  yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => client.connect(near), catch: failed }),
    () => Effect.promise(() => client.close()),
  );
  return client;
});

export const callTool = (client: Client, call: ToolCall): Effect.Effect<string, ResolverError> =>
  pipe(
    Effect.tryPromise({
      try: () => client.callTool({ name: call.name, arguments: { ...call.arguments } }),
      catch: failed,
    }),
    Effect.map(({ content }) => Inspectable.toStringUnknown(content)),
  );

export const resolverIn = ({
  mcpServers = {},
}: Options): Option.Option<McpSdkServerConfigWithInstance> => {
  const { resolver } = mcpServers;
  if (Predicate.isNotUndefined(resolver) && "instance" in resolver) {
    return Option.some(resolver);
  }
  return Option.none();
};

const playRound = Effect.fn(function* playRound(calls: readonly ToolCall[], options: Options) {
  const server = yield* Effect.fromOption(resolverIn(options), () => failed("no resolver"));
  const client = yield* connected(server);
  return yield* Effect.forEach(calls, (call) => callTool(client, call), { concurrency: 1 });
}, Effect.scoped);

export const scriptedSession = (
  rounds: readonly (readonly ToolCall[])[],
): Layer.Layer<ClaudeSession | SessionLog> =>
  Layer.sync(SessionLog, () => MutableList.make<Asked>()).pipe(
    Layer.flatMap((context) => {
      const log = Context.get(context, SessionLog);
      const messages: ClaudeSession["Service"]["messages"] = (prompt, options) =>
        pipe(
          Arr.get(rounds, log.length),
          Option.getOrElse((): readonly ToolCall[] => []),
          (calls) => playRound(calls, options),
          Effect.map((answers) => {
            MutableList.append(log, { prompt, options, answers });
            return Stream.empty;
          }),
          Stream.unwrap,
        );
      return Layer.mergeAll(
        Layer.succeed(SessionLog, log),
        Layer.succeed(ClaudeSession, { messages }),
      );
    }),
  );

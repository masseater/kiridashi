import { ClaudeSession, resolverFailed } from "@kiridashi/resolver";
import { callTool, connected, resolverIn } from "@kiridashi/resolver/scripted-session";
import { Array as Arr, Effect, Layer, Schema, Stream, String as Str, pipe } from "effect";

import { StepGate } from "./step-gate.ts";

/** @hime5 kiridashi.testing.cluster-pattern */
const CLUSTER_PATTERN = /"rawClusterId":"(?<cluster>[^"]+)"/gu;

/** @hime5 kiridashi.testing.names */
const NAMES = ["白髪の老魔術師", "赤い外套の剣士", "落ち着いた語り手", "快活な少女"] as const;

/** @hime5 kiridashi.testing.saved */
const Saved = Schema.fromJsonString(Schema.Struct({ characterId: Schema.String }));

/** @hime5 kiridashi.testing.committed */
const Committed = Schema.fromJsonString(
  Schema.Struct({
    remainingUnassignedCount: Schema.Int,
    remainingSampleIds: Schema.Array(Schema.String),
  }),
);

/** @hime5 kiridashi.testing.content */
const Content = pipe(Schema.Struct({ text: Schema.String }), Schema.Array, Schema.fromJsonString);

type ToolCall = Parameters<typeof callTool>[1];

type ResolverFailure = ReturnType<typeof resolverFailed>;

/** @hime5 kiridashi.testing.ask */
type Ask = (call: ToolCall) => Effect.Effect<string, ResolverFailure>;

const askAs = Effect.fn(function* askAs<
  Answer extends Schema.ConstraintDecoder<unknown> & { readonly Encoded: string },
>(ask: Ask, answer: Answer, call: ToolCall) {
  const content = yield* ask(call);
  const parts = yield* pipe(content, Schema.decodeEffect(Content), Effect.orDie);
  const text = pipe(
    parts,
    Arr.map((part) => part.text),
    Arr.join(""),
  );
  return yield* pipe(text, Schema.decodeEffect(answer), Effect.orDie);
});

const register = (
  ask: Ask,
  name: string,
  isCoreCharacter: boolean,
): Effect.Effect<typeof Saved.Type, ResolverFailure> =>
  askAs(ask, Saved, {
    name: "upsert_character",
    arguments: { name, isProvisionalName: true, isCoreCharacter, personaNotes: "" },
  });

const nameCast = Effect.fn(function* nameCast(ask: Ask, clusters: readonly string[]) {
  const clusterAssignments = yield* Effect.forEach(
    Arr.zip(clusters, NAMES),
    ([rawClusterId, name]) =>
      pipe(
        register(ask, name, true),
        Effect.map(({ characterId }) => ({ rawClusterId, characterId, confidence: 0.9 })),
      ),
    { concurrency: 1 },
  );
  yield* ask({ name: "commit_utterance_patches", arguments: { clusterAssignments } });
});

const nameRest = (
  ask: Ask,
  characterId: string,
  utteranceIds: readonly string[],
): Effect.Effect<void, ResolverFailure> =>
  Effect.gen(function* nameRest_() {
    const utterancePatches = pipe(
      utteranceIds,
      Arr.map((utteranceId) => ({
        utteranceId,
        action: "ASSIGN",
        characterId,
        confidence: 0.9,
        correctedTranscript: "通りすがりのセリフ。",
      })),
    );
    const { remainingSampleIds } = yield* askAs(ask, Committed, {
      name: "commit_utterance_patches",
      arguments: { utterancePatches },
    });
    if (Arr.isReadonlyArrayNonEmpty(remainingSampleIds)) {
      yield* nameRest(ask, characterId, remainingSampleIds);
    }
  });

const nameScene = Effect.fn(function* nameScene(ask: Ask) {
  const { characterId } = yield* register(ask, "通りすがりの町人", false);
  yield* nameRest(ask, characterId, []);
});

/** @hime5 kiridashi.testing.imagined-claude */
export const ImaginedClaude = Layer.effect(
  ClaudeSession,
  Effect.gen(function* ImaginedClaude_() {
    const { around } = yield* StepGate;
    const messages: ClaudeSession["Service"]["messages"] = (prompt, options) =>
      pipe(
        Effect.gen(function* messages_() {
          const server = yield* Effect.fromOption(resolverIn(options), () =>
            resolverFailed("resolver が渡されていない"),
          );
          const client = yield* connected(server);
          const ask: Ask = (call) => callTool(client, call);
          const clusters = pipe(
            prompt,
            Str.matchAll(CLUSTER_PATTERN),
            Arr.fromIterable,
            Arr.map(([, cluster = ""]) => cluster),
            Arr.dedupe,
          );
          const isCast = pipe(prompt, Str.includes("この作品の主要なクラスタ"));
          yield* Effect.when(nameCast(ask, clusters), Effect.succeed(isCast));
          yield* Effect.when(nameScene(ask), Effect.succeed(!isCast));
          return Stream.empty;
        }),
        Effect.scoped,
        around,
        Stream.unwrap,
      );
    return { messages };
  }),
);

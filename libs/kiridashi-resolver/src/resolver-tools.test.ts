import { expect, layer } from "@effect/vitest";
import { StageExecutor } from "@kiridashi/executor";
import { ONE, ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Layer, Option, pipe } from "effect";

import {
  callTool,
  connected,
  imaginedTalk,
  lineId,
  memoryLedger,
} from "#/scripted-session/index.ts";

import { resolverMcpServer } from "./resolver-mcp-tools.ts";

const { video: VIDEO, lines: LINES, voices: VOICES } = imaginedTalk();

/** @hime5 kiridashi.resolver.tools-test.executor */
const executor = Layer.succeed(StageExecutor, {
  execute: () =>
    Effect.succeed({
      executedBackend: "local" as const,
      resultJson: { answer: "白髪の男性が話している" },
      outputTempPaths: {},
    }),
});

const answerTo = Effect.fn(function* answerTo(
  name: string,
  given: Readonly<Record<string, unknown>>,
) {
  const server = yield* resolverMcpServer({ videoId: VIDEO, sceneId: Option.none() });
  const client = yield* connected(server);
  return yield* callTool(client, { name, arguments: given });
});

/** @hime5 kiridashi.resolver.tools-test.machine */
const machine = Layer.merge(memoryLedger({ utterances: LINES, characters: [] }, VOICES), executor);

layer(machine)("the tools Claude can call", (it) => {
  it.effect("offers exactly the five text tools", () =>
    Effect.gen(function* gen() {
      const server = yield* resolverMcpServer({ videoId: VIDEO, sceneId: Option.none() });
      const client = yield* connected(server);
      const { tools } = yield* Effect.promise(() => client.listTools());

      expect(
        pipe(
          tools,
          Arr.map(({ name }) => name),
        ),
      ).toStrictEqual([
        "get_dialogue_window",
        "ask_local_vlm",
        "compare_voice_metrics",
        "upsert_character",
        "commit_utterance_patches",
      ]);
    }),
  );

  it.effect("returns the lines around one line", () =>
    Effect.gen(function* gen() {
      const answer = yield* answerTo("get_dialogue_window", {
        centerUtteranceId: lineId(ZERO),
        radius: ONE,
      });

      expect(answer).toContain("うん。");
      expect(answer).not.toContain("次の町へ。");
    }),
  );

  it.effect("refuses a machine label as a name", () =>
    Effect.gen(function* gen() {
      const answer = yield* answerTo("upsert_character", {
        name: "SPEAKER_01",
        isProvisionalName: true,
        isMainCharacter: true,
        personaNotes: "",
      });

      expect(answer).toContain("記号的な話者IDは禁止");
    }),
  );
});

layer(machine)("the tools that look closer", (it) => {
  it.effect("compares the voices of a cluster and a line", () =>
    Effect.gen(function* gen() {
      const answer = yield* answerTo("compare_voice_metrics", { targetIds: ["c0", lineId(ONE)] });

      expect(answer).toContain("[[1,0],[0,1]]");
    }),
  );

  it.effect("hands over only the words of the local visual model", () =>
    Effect.gen(function* gen() {
      const answer = yield* answerTo("ask_local_vlm", {
        utteranceId: lineId(ZERO),
        question: "誰が話している?",
      });

      expect(answer).toContain("白髪の男性が話している");
    }),
  );
});

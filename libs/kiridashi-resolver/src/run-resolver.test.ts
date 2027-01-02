import { expect, layer } from "@effect/vitest";
import { StageExecutor } from "@kiridashi/executor";
import { ONE, TWO, ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Layer, MutableList, Ref, String as Str, pipe } from "effect";

import {
  LedgerContents,
  SessionLog,
  imaginedTalk,
  lineId,
  memoryLedger,
  personId,
  sceneIdOf,
  scriptedSession,
} from "#/scripted-session/index.ts";

import { resolveCast, resolveScene } from "./run-resolver.ts";

type ToolCall = Parameters<typeof scriptedSession>[0][number][number];

const { video: VIDEO, lines: LINES, voices: VOICES } = imaginedTalk();

/** @hime5 kiridashi.resolver.test.mage */
const MAGE = personId(ZERO);

/** @hime5 kiridashi.resolver.test.executor */
const executor = Layer.succeed(StageExecutor, {
  execute: () =>
    Effect.succeed({
      executedBackend: "local" as const,
      resultJson: { answer: "白髪の男性が話している" },
      outputTempPaths: {},
    }),
});

const register = (name: string): ToolCall => ({
  name: "upsert_character",
  arguments: {
    name,
    isProvisionalName: true,
    isMainCharacter: true,
    personaNotes: "一人称は「わし」",
  },
});

const commit = (given: ToolCall["arguments"]): ToolCall => ({
  name: "commit_utterance_patches",
  arguments: given,
});

const say = (index: number, more: ToolCall["arguments"]): ToolCall["arguments"] => ({
  utteranceId: lineId(index),
  action: "ASSIGN",
  characterId: MAGE,
  confidence: 0.9,
  ...more,
});

/** @hime5 kiridashi.resolver.test.first-line */
const FIRST_LINE = say(ZERO, { correctedTranscript: "水を買う。" });

/** @hime5 kiridashi.resolver.test.noise-line */
const NOISE_LINE = say(ONE, { action: "DISCARD_NOISE" });

/** @hime5 kiridashi.resolver.test.first-commit */
const FIRST_COMMIT = commit({ utterancePatches: [FIRST_LINE] });

/** @hime5 kiridashi.resolver.test.outside-commit */
const OUTSIDE_COMMIT = commit({ utterancePatches: [say(TWO, {})] });

/** @hime5 kiridashi.resolver.test.noise-commit */
const NOISE_COMMIT = commit({ utterancePatches: [NOISE_LINE] });

const machine = (
  rounds: readonly (readonly ToolCall[])[],
): Layer.Layer<
  | LedgerContents
  | SessionLog
  | Layer.Success<ReturnType<typeof scriptedSession>>
  | Layer.Success<ReturnType<typeof memoryLedger>>
  | StageExecutor
> =>
  Layer.mergeAll(
    memoryLedger({ utterances: LINES, characters: [] }, VOICES),
    executor,
    scriptedSession(rounds),
  );

/** @hime5 resolver.run-resolver-test.speakers */
const speakers = Effect.gen(function* speakers_() {
  const contents = yield* LedgerContents;
  const { utterances } = yield* Ref.get(contents);
  return pipe(
    utterances,
    Arr.map(({ characterId }) => characterId ?? "nobody"),
  );
});

/** @hime5 resolver.run-resolver-test.conversations */
const conversations = pipe(SessionLog, Effect.map(MutableList.toArray));

layer(
  machine([
    [
      register("SPEAKER_01"),
      register("白髪の老魔術師"),
      commit({
        clusterAssignments: [{ rawClusterId: "c0", characterId: MAGE, confidence: 0.9 }],
      }),
    ],
  ]),
)("the pass over the whole cast", (it) => {
  it.effect("names every main cluster and leaves the side roles to the scenes", () =>
    Effect.gen(function* gen() {
      yield* resolveCast(VIDEO);
      const named = yield* speakers;
      const asked = yield* conversations;

      expect(named).toStrictEqual([MAGE, "nobody", MAGE]);
      expect(asked).toHaveLength(ONE);
      expect(asked).toMatchObject([
        {
          options: {
            settingSources: [],
            tools: [],
            allowedTools: ["mcp__resolver__*"],
            permissionMode: "dontAsk",
            maxTurns: 20,
          },
        },
      ]);
    }),
  );
});

layer(machine([[register("白髪の老魔術師"), FIRST_COMMIT], [OUTSIDE_COMMIT], [NOISE_COMMIT]]))(
  "the pass over one scene",
  (it) => {
    it.effect("asks again about the lines left until none is unnamed", () =>
      Effect.gen(function* gen() {
        yield* resolveScene(VIDEO, sceneIdOf(ZERO));
        const asked = yield* conversations;
        const named = yield* speakers;
        const contents = yield* LedgerContents;
        const { utterances } = yield* Ref.get(contents);

        expect(asked).toHaveLength(ONE + TWO);

        const isFollowUp = pipe(
          asked,
          Arr.map(({ prompt }) => pipe(prompt, Str.includes("まだ話者が"))),
        );

        expect(isFollowUp).toStrictEqual([false, true, true]);
        expect(named[TWO]).toBe("nobody");
        expect(utterances).toMatchObject([
          { rawTranscript: "水をかう。", transcript: "水を買う。", characterId: MAGE },
          { isDiscarded: true },
          { isDiscarded: false },
        ]);
      }),
    );
  },
);

layer(machine([]))("a scene Claude never finishes", (it) => {
  it.effect("fails with the number of lines left", () =>
    Effect.gen(function* gen() {
      const error = yield* Effect.flip(resolveScene(VIDEO, sceneIdOf(ZERO)));

      expect(error.message).toBe("話者を決められなかった発話が 2 件残った");
    }),
  );

  it.effect("does not ask Claude about a scene without speech", () =>
    Effect.gen(function* gen() {
      const before = yield* conversations;
      yield* resolveScene(VIDEO, sceneIdOf(TWO));
      const after = yield* conversations;

      expect(after).toHaveLength(Arr.length(before));
    }),
  );
});

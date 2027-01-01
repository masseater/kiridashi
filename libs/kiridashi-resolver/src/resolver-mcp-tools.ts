import { createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import type {
  McpSdkServerConfigWithInstance,
  SdkMcpToolDefinition,
} from "@anthropic-ai/claude-agent-sdk";
import type { StageExecutor } from "@kiridashi/executor";
import { Effect, pipe } from "effect";
import type { Context } from "effect";

import type { ResolveScope, ResolverLedger } from "./resolver-ledger.ts";
import { textTool } from "./text-tool.ts";
import {
  askLocalVlm,
  commitUtterancePatches,
  compareVoiceMetrics,
  getDialogueWindow,
  upsertCharacter,
} from "./tool-answers.ts";
import {
  AskVlmInput,
  CommitPatchesInput,
  CompareVoicesInput,
  DialogueWindowInput,
  UpsertCharacterInput,
} from "./tool-schemas.ts";

/** @hime5 kiridashi.resolver.tool-context */
type ToolContext = Context.Context<ResolverLedger | StageExecutor>;

const readingTools = (
  scope: ResolveScope,
  context: ToolContext,
): readonly SdkMcpToolDefinition[] => [
  textTool(
    {
      name: "get_dialogue_window",
      description: "指定した発話の前後、または指定したクラスタの発話を時刻順に返す。",
      input: DialogueWindowInput,
      answer: (input) => getDialogueWindow(scope, input),
    },
    context,
  ),
  textTool(
    {
      name: "ask_local_vlm",
      description: "発話区間の映像について手元の視覚モデルに質問し、文章の答えだけを受け取る。",
      input: AskVlmInput,
      answer: askLocalVlm,
    },
    context,
  ),
  textTool(
    {
      name: "compare_voice_metrics",
      description:
        "クラスタ ID か発話 ID 同士の声紋の類似度と、登録済みの人物で声が近い上位 5 人を返す。",
      input: CompareVoicesInput,
      answer: (input) => compareVoiceMetrics(scope, input),
    },
    context,
  ),
];

const writingTools = (
  scope: ResolveScope,
  context: ToolContext,
): readonly SdkMcpToolDefinition[] => [
  textTool(
    {
      name: "upsert_character",
      description: "人物を登録または更新する。名前は本名か、外見や声に基づく具体的な仮名に限る。",
      input: UpsertCharacterInput,
      answer: (input) => upsertCharacter(scope, input),
    },
    context,
  ),
  textTool(
    {
      name: "commit_utterance_patches",
      description:
        "発話の話者と校正した文字起こしを確定する。remainingUnassignedCount が 0 になるまで終わらない。",
      input: CommitPatchesInput,
      answer: (input) => commitUtterancePatches(scope, input),
    },
    context,
  ),
];

export const resolverMcpServer = (
  scope: ResolveScope,
): Effect.Effect<McpSdkServerConfigWithInstance, never, ResolverLedger | StageExecutor> =>
  pipe(
    Effect.context<ResolverLedger | StageExecutor>(),
    Effect.map((context) =>
      createSdkMcpServer({
        name: "resolver",
        version: "1.0.0",
        alwaysLoad: true,
        tools: [...readingTools(scope, context), ...writingTools(scope, context)],
      }),
    ),
  );

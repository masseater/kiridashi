import type { StageExecutor } from "@kiridashi/executor";
import type { SceneId, VideoId } from "@kiridashi/studio-schema";
import { ONE, ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { askClaude } from "./ask-claude.ts";
import type { Assignment } from "./ask-claude.ts";
import { castBrief } from "./cast-brief.ts";
import type { ClaudeSession } from "./claude-session.ts";
import { unassignedIn } from "./dialogue.ts";
import {
  CAST_SYSTEM_PROMPT,
  SCENE_SYSTEM_PROMPT,
  castPrompt,
  remainingPrompt,
  scenePrompt,
} from "./prompts.ts";
import { ResolverError } from "./resolver-error.ts";
import { ResolverLedger } from "./resolver-ledger.ts";
import type { ResolveScope, Utterance, VideoText } from "./resolver-ledger.ts";

/** @hime5 kiridashi.resolver.completion-rounds */
const COMPLETION_ROUNDS = 4;

const remainingIn = Effect.fn(function* remainingIn(scope: ResolveScope) {
  const ledger = yield* ResolverLedger;
  const text = yield* ledger.readVideo(scope.videoId);
  return unassignedIn(scope, text);
});

const askUntilNamed = (
  assignment: Assignment,
  rounds: number,
): Effect.Effect<
  readonly Utterance[],
  ResolverError,
  ClaudeSession | ResolverLedger | StageExecutor
> =>
  Effect.gen(function* askUntilNamed_() {
    yield* askClaude(assignment);
    const remaining = yield* remainingIn(assignment.scope);
    if (Arr.isReadonlyArrayEmpty(remaining) || rounds <= ONE) {
      return remaining;
    }
    const prompt = remainingPrompt(assignment.prompt, remaining);
    return yield* askUntilNamed({ ...assignment, prompt }, rounds - ONE);
  });

export const resolveCast = Effect.fn(function* resolveCast(videoId: typeof VideoId.Type) {
  const ledger = yield* ResolverLedger;
  const text = yield* ledger.readVideo(videoId);
  const voices = yield* ledger.readVoices(videoId);
  const brief = castBrief(text, voices);
  if (Arr.isReadonlyArrayEmpty(brief.clusters)) {
    return;
  }
  const prompt = yield* castPrompt(text.characters, brief);
  const scope = { videoId, sceneId: Option.none() };
  yield* askUntilNamed({ scope, systemPrompt: CAST_SYSTEM_PROMPT, prompt }, COMPLETION_ROUNDS);
});

const nameEveryLine = Effect.fn(function* nameEveryLine(
  text: VideoText,
  videoId: typeof VideoId.Type,
  sceneId: typeof SceneId.Type,
) {
  const prompt = yield* scenePrompt(text, sceneId);
  const scope = { videoId, sceneId: Option.some(sceneId) };
  const remaining = yield* askUntilNamed(
    { scope, systemPrompt: SCENE_SYSTEM_PROMPT, prompt },
    COMPLETION_ROUNDS,
  );
  const message = `話者を決められなかった発話が ${String(Arr.length(remaining))} 件残った`;
  yield* Effect.when(ResolverError.make({ message }), Effect.succeed(Arr.length(remaining) > ZERO));
});

export const resolveScene = Effect.fn(function* resolveScene(
  videoId: typeof VideoId.Type,
  sceneId: typeof SceneId.Type,
) {
  const ledger = yield* ResolverLedger;
  const text = yield* ledger.readVideo(videoId);
  const hasSpeech = pipe(
    text.utterances,
    Arr.some((utterance) => utterance.sceneId === sceneId),
  );
  yield* Effect.when(nameEveryLine(text, videoId, sceneId), Effect.succeed(hasSpeech));
});

import type { StudioCommand } from "@kiridashi/studio-schema";
import { Effect, Match } from "effect";

import { saveSettings } from "#/db/index.ts";
import { Orchestrator } from "#/pipeline/index.ts";

import { mergeCharacters, renameCharacter } from "./edit-cast.ts";
import { adjustPadding, reassign, toggleDiscard, updateTranscript } from "./edit-lines.ts";
import { ingest } from "./ingest.ts";

/** @stability unstable */
export const runCommand = Effect.fn(function* runCommand(command: typeof StudioCommand.Type) {
  const orchestrator = yield* Orchestrator;
  return yield* Match.valueTags(command, {
    IngestVideo: ({ sourcePath }) => Effect.asVoid(ingest(sourcePath)),
    PauseVideoJob: ({ videoId }) => orchestrator.pause(videoId),
    ResumeVideoJob: ({ videoId }) => orchestrator.start(videoId),
    UpdateRoutingConfig: saveSettings,
    ReassignUtterances: reassign,
    ToggleDiscardUtterances: toggleDiscard,
    UpdateUtteranceTranscript: updateTranscript,
    AdjustUtterancePadding: adjustPadding,
    RenameCharacter: renameCharacter,
    MergeCharacters: mergeCharacters,
  });
});

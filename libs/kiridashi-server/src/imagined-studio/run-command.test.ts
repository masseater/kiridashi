import type { layer as NodeServicesLive } from "@effect/platform-node/NodeServices";
import { expect, layer } from "@effect/vitest";
import type { Vitest } from "@effect/vitest";
import { ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, FileSystem, Option, pipe } from "effect";
import type { Layer } from "effect";

import { FinishedStudio, FinishedStudioLive } from "./finished-studio.ts";
import { readLedger, send } from "./studio-client.ts";

/** @hime5 kiridashi.testing.run-command.studio-tests */
type StudioTests = Vitest.MethodsNonLive<FinishedStudio | Layer.Success<typeof NodeServicesLive>>;

/** @hime5 kiridashi.commands.test.line */
const LINE = { first: 0, second: 1, merged: 2, kept: 3, padded: 10, discarded: 20 } as const;

/** @hime5 kiridashi.commands.test.padding */
const PADDING = { padPreMs: 10, padPostMs: 20 } as const;

/** @hime5 kiridashi.commands.test.ok */
const DONE = 204;

/** @hime5 kiridashi.commands.test.rejected */
const REJECTED = 422;

const lineAt = Effect.fn(function* lineAt(index: number) {
  const { utterances } = yield* readLedger;
  return yield* Effect.fromOption(Arr.get(utterances, index));
});

const characterOf = Effect.fn(function* characterOf(characterId: string | null) {
  const { characters } = yield* readLedger;
  return yield* pipe(
    characters,
    Arr.findFirst((character) => character.characterId === characterId),
    Effect.fromOption,
  );
});

const speakersOf = (
  rows: readonly Readonly<{ characterId: string | null }>[],
): readonly (string | null)[] =>
  pipe(
    rows,
    Arr.map(({ characterId }) => characterId),
  );

const spokenAt = Effect.fn(function* spokenAt(index: number) {
  const line = yield* lineAt(index);
  const speaker = yield* characterOf(line.characterId);
  return [line, speaker] as const;
});

const reassigning = (it: StudioTests): void => {
  it.effect(
    "話者を振り直すと、手で決めた割り当てになり、両方の声の数が変わる",
    Effect.fn(function* reassigns() {
      const [line, source] = yield* spokenAt(LINE.first);
      const [, target] = yield* spokenAt(LINE.second);
      const status = yield* send({
        _tag: "ReassignUtterances",
        utteranceIds: [line.utteranceId],
        characterId: target.characterId,
      });
      const after = yield* lineAt(LINE.first);
      const sourceAfter = yield* characterOf(source.characterId);
      const targetAfter = yield* characterOf(target.characterId);

      expect(status).toBe(DONE);
      expect(after).toMatchObject({
        characterId: target.characterId,
        assignmentSource: "user",
        confidence: 1,
      });
      expect(sourceAfter.voiceSampleCount).toBe(source.voiceSampleCount - ONE);
      expect(targetAfter.voiceSampleCount).toBe(target.voiceSampleCount + ONE);
    }),
  );
};

const padding = (it: StudioTests): void => {
  it.effect(
    "余白を変えると、その声だけを切り直す",
    Effect.fn(function* adjusts() {
      const fs = yield* FileSystem.FileSystem;
      const { root, settled } = yield* FinishedStudio;
      const { utteranceId } = yield* lineAt(LINE.padded);
      yield* send({ _tag: "AdjustUtterancePadding", utteranceId, ...PADDING });
      yield* settled;
      const after = yield* lineAt(LINE.padded);
      const clip = yield* fs.readFileString(`${root}/blobs/utterances/${utteranceId}.vocal.wav`);

      expect(after).toMatchObject({
        clampedStartMs: after.startMs - PADDING.padPreMs,
        clampedEndMs: after.endMs + PADDING.padPostMs,
        vocalReady: true,
        clipCacheReady: false,
      });
      expect(clip).toBe(`${String(after.clampedStartMs)}-${String(after.clampedEndMs)}`);
    }),
  );
};

const discarding = (it: StudioTests): void => {
  it.effect(
    "捨てた発話は声の見本から外れ、戻すと元に戻る",
    Effect.fn(function* discards() {
      const { settled } = yield* FinishedStudio;
      const line = yield* lineAt(LINE.discarded);
      const before = yield* characterOf(line.characterId);
      yield* send({
        _tag: "ToggleDiscardUtterances",
        utteranceIds: [line.utteranceId],
        isDiscarded: true,
      });
      const during = yield* characterOf(line.characterId);
      yield* send({
        _tag: "ToggleDiscardUtterances",
        utteranceIds: [line.utteranceId],
        isDiscarded: false,
      });
      yield* settled;
      const after = yield* characterOf(line.characterId);

      expect(during.voiceSampleCount).toBe(before.voiceSampleCount - ONE);
      expect(after.voiceSampleCount).toBe(before.voiceSampleCount);
    }),
  );
};

const merging = (it: StudioTests): void => {
  it.effect(
    "統合すると、発話がすべて残す側へ移り、もう片方は消える",
    Effect.fn(function* merges() {
      const source = yield* lineAt(LINE.merged);
      const target = yield* lineAt(LINE.kept);
      const sourceCharacterId = yield* Effect.fromOption(Option.fromNullOr(source.characterId));
      const targetCharacterId = yield* Effect.fromOption(Option.fromNullOr(target.characterId));
      yield* send({ _tag: "MergeCharacters", sourceCharacterId, targetCharacterId });
      const after = yield* readLedger;

      expect(speakersOf(after.characters)).not.toContain(sourceCharacterId);
      expect(speakersOf(after.utterances)).not.toContain(sourceCharacterId);
    }),
  );

  it.effect(
    "無いファイルの取り込みは理由を付けて断る",
    Effect.fn(function* rejects() {
      const { post } = yield* FinishedStudio;
      const response = yield* post("/api/commands", {
        _tag: "IngestVideo",
        sourcePath: "/nowhere/movie.mp4",
      });
      const text = yield* Effect.promise(() => response.text());

      expect(response.status).toBe(REJECTED);
      expect(text).toContain("/nowhere/movie.mp4");
    }),
  );
};

layer(FinishedStudioLive, { excludeTestServices: true, timeout: "1 minute" })("操作", (it) => {
  reassigning(it);
  padding(it);
  discarding(it);
  merging(it);
});

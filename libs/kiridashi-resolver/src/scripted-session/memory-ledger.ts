import {
  CLUSTER_TIER,
  CharacterId,
  ONE,
  SceneId,
  TWO,
  UtteranceId,
  VideoId,
  ZERO,
} from "@kiridashi/studio-schema";
import { Array as Arr, Context, Effect, Layer, Option, Ref, String as Str, pipe } from "effect";

import { ResolverLedger } from "#/resolver-ledger.ts";
import type {
  Character,
  CharacterDraft,
  Utterance,
  UtterancePatch,
  VideoText,
  Voices,
} from "#/resolver-ledger.ts";

/** @hime5 kiridashi.resolver.test.ulid-width */
const ULID_WIDTH = 26;

/** @hime5 kiridashi.resolver.test.line-ms */
const LINE_MS = 2000;

/** @hime5 kiridashi.resolver.test.screen */
const SCREEN = { width: 1280, height: 720, bytes: 10 } as const;

const ulid = (label: string): string => pipe(label, Str.padStart(ULID_WIDTH, "0"));

/** @hime5 kiridashi.resolver.test.video */
const VIDEO = VideoId.make(`vid_${ulid("1")}`);

export const lineId = (index: number): typeof UtteranceId.Type =>
  UtteranceId.make(`utt_${ulid(String(index))}`);

export const sceneIdOf = (index: number): typeof SceneId.Type =>
  SceneId.make(`scn_${ulid(String(index))}`);

export const personId = (index: number): typeof CharacterId.Type =>
  CharacterId.make(`chr_${ulid(String(index))}`);

/** @hime5 kiridashi.resolver.test.line-facts */
type LineFacts = Readonly<{
  index: number;
  scene: number;
  cluster: string;
  clusterTier: Utterance["clusterTier"];
  says: string;
}>;

const lineOf = ({ index, scene, cluster, clusterTier, says }: LineFacts): Utterance => ({
  utteranceId: lineId(index),
  videoId: VIDEO,
  sceneId: sceneIdOf(scene),
  utteranceIndex: index,
  startMs: index * LINE_MS,
  endMs: index * LINE_MS + LINE_MS,
  padPreMs: 0,
  padPostMs: 0,
  clampedStartMs: index * LINE_MS,
  clampedEndMs: index * LINE_MS + LINE_MS,
  rawTranscript: says,
  transcript: says,
  words: [],
  isOverlapped: false,
  isDiscarded: false,
  rawClusterId: cluster,
  clusterTier,
  vlmRequired: false,
  vlmObservation: Option.getOrNull(Option.none()),
  characterId: Option.getOrNull(Option.none()),
  assignmentSource: Option.getOrNull(Option.none()),
  confidence: 0,
  vocalReady: true,
  thumbReady: true,
  clipCacheReady: false,
});

/** @hime5 kiridashi.resolver.test.lines */
const LINES = [
  lineOf({
    index: ZERO,
    scene: ZERO,
    cluster: "c0",
    clusterTier: CLUSTER_TIER.main,
    says: "水をかう。",
  }),
  lineOf({
    index: ONE,
    scene: ZERO,
    cluster: "m0",
    clusterTier: CLUSTER_TIER.localMob,
    says: "うん。",
  }),
  lineOf({
    index: TWO,
    scene: ONE,
    cluster: "c0",
    clusterTier: CLUSTER_TIER.main,
    says: "次の町へ。",
  }),
];

/** @hime5 kiridashi.resolver.test.voices */
const VOICES = {
  [lineId(ZERO)]: Float32Array.of(ONE, ZERO),
  [lineId(ONE)]: Float32Array.of(ZERO, ONE),
  [lineId(TWO)]: Float32Array.of(ONE, ZERO),
};

/** @hime5 kiridashi.resolver.test.imagined-talk */
type ImaginedTalk = Readonly<{
  video: typeof VIDEO;
  lines: readonly Utterance[];
  voices: typeof VOICES;
}>;

export const imaginedTalk = (): ImaginedTalk => ({ video: VIDEO, lines: LINES, voices: VOICES });

const characterFrom = (draft: CharacterDraft, characterId: typeof CharacterId.Type): Character => ({
  characterId,
  name: draft.name,
  isProvisionalName: draft.isProvisionalName,
  isMainCharacter: draft.isMainCharacter,
  scopeVideoId: Option.getOrNull(Option.none()),
  avatarBlobId: Option.getOrNull(Option.none()),
  personaNotes: draft.personaNotes,
  voiceSampleCount: 0,
  createdAt: 0,
  updatedAt: 0,
});

const patched = (line: Utterance, patches: readonly UtterancePatch[]): Utterance =>
  pipe(
    patches,
    Arr.findLast(({ utteranceId }) => utteranceId === line.utteranceId),
    Option.match({
      onNone: () => line,
      onSome: ({ characterId, isDiscarded, correctedTranscript }) => ({
        ...line,
        characterId: Option.getOrElse(characterId, () => line.characterId),
        isDiscarded,
        transcript: Option.getOrElse(correctedTranscript, () => line.transcript),
      }),
    }),
  );

export class LedgerContents extends Context.Service<LedgerContents, Ref.Ref<VideoText>>()(
  "@kiridashi/resolver/scripted-session/memory-ledger/LedgerContents",
) {}

const ledgerOn = (contents: Ref.Ref<VideoText>, voices: Voices): ResolverLedger["Service"] => ({
  readVideo: () => Ref.get(contents),
  readVoices: () => Effect.succeed(voices),
  readVisualTarget: () =>
    Effect.succeed({
      proxy: {
        logicalName: "scene_0.proxy.mp4",
        localPath: "/media/scene_0.proxy.mp4",
        byteLength: SCREEN.bytes,
      },
      sceneOffsetStartMs: 0,
      modelTier: "qwen3-vl-4b-uqff4",
      startMs: 0,
      endMs: LINE_MS,
    }),
  saveCharacter: (_scope, draft) =>
    Ref.modify(contents, (text) => {
      const characterId = Option.getOrElse(draft.characterId, () =>
        personId(Arr.length(text.characters)),
      );
      const others = pipe(
        text.characters,
        Arr.filter((character) => character.characterId !== characterId),
      );
      const characters = [...others, characterFrom(draft, characterId)];
      return [characterId, { ...text, characters }];
    }),
  applyPatches: (_scope, patches) =>
    Ref.modify(contents, (text) => [
      Arr.length(patches),
      {
        ...text,
        utterances: pipe(
          text.utterances,
          Arr.map((line) => patched(line, patches)),
        ),
      },
    ]),
});

export const memoryLedger = (
  text: VideoText,
  voices: Voices,
): Layer.Layer<LedgerContents | ResolverLedger> =>
  Layer.effectContext(
    Effect.gen(function* memoryLedger_() {
      const contents = yield* Ref.make(text);
      return Context.make(LedgerContents, contents).pipe(
        Context.add(ResolverLedger, ledgerOn(contents, voices)),
      );
    }),
  );

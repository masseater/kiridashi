import { AvatarBlobId } from "@kiridashi/studio-schema";
import type { UtteranceId } from "@kiridashi/studio-schema";
import { Effect, Option, String as Str, pipe } from "effect";

import { readUtterances } from "#/db/index.ts";
import { LedgerError } from "#/ledger-error.ts";
import { Blob, commitBlob } from "#/storage/index.ts";

import { stageLines } from "./slice-lines.ts";
import type { Video } from "./stage.ts";
import type { StagedCharacter } from "./staged-changes.ts";

/** @hime5 kiridashi.pipeline.utterance-prefix */
const UTTERANCE_PREFIX = "utt_";

const avatarIdOf = (utteranceId: typeof UtteranceId.Type): typeof AvatarBlobId.Type =>
  AvatarBlobId.make(pipe(utteranceId, Str.replace(UTTERANCE_PREFIX, "")));

const cutAvatar = Effect.fn(function* cutAvatar(
  video: Video,
  utteranceId: typeof UtteranceId.Type,
) {
  const lines = yield* readUtterances([utteranceId]);
  const [cut] = yield* stageLines(video, lines);
  const avatarBlobId = avatarIdOf(utteranceId);
  const { outputThumbWebpPath } = yield* Effect.fromOption(Option.fromNullishOr(cut), () =>
    LedgerError.make({ message: `アイコンの元になる発話が見つからない: ${utteranceId}` }),
  );
  yield* commitBlob(outputThumbWebpPath, Blob.Avatar({ avatarBlobId }));
  return avatarBlobId;
}, Effect.scoped);

/** @stability unstable */
export const keepAvatar = Effect.fn(function* keepAvatar(
  video: Video,
  { character, avatarSource }: StagedCharacter,
) {
  const avatarBlobId = yield* pipe(
    avatarSource,
    Option.match({
      onNone: () => Effect.succeed(character.avatarBlobId),
      onSome: (utteranceId) => cutAvatar(video, utteranceId),
    }),
  );
  return { ...character, avatarBlobId };
});

import { Schema } from "effect";

import { ONE, ZERO } from "./numbers.ts";

/** @hime5 kiridashi.ids.padding-limit-ms */
const PADDING_LIMIT_MS = 1000;

/** @hime5 kiridashi.ids.ulid-pattern */
const ULID_PATTERN = /^[0-9A-HJKMNP-TV-Z]{26}$/u;

/** @hime5 kiridashi.ids.video-id */
export const VideoId = Schema.String.check(Schema.isPattern(/^vid_[0-9A-HJKMNP-TV-Z]{26}$/u)).pipe(
  Schema.brand("VideoId"),
  Schema.annotate({ identifier: "VideoId" }),
);

/** @hime5 kiridashi.ids.character-id */
export const CharacterId = Schema.String.check(
  Schema.isPattern(/^chr_[0-9A-HJKMNP-TV-Z]{26}$/u),
).pipe(Schema.brand("CharacterId"), Schema.annotate({ identifier: "CharacterId" }));

/** @hime5 kiridashi.ids.utterance-id */
export const UtteranceId = Schema.String.check(
  Schema.isPattern(/^utt_[0-9A-HJKMNP-TV-Z]{26}$/u),
).pipe(Schema.brand("UtteranceId"), Schema.annotate({ identifier: "UtteranceId" }));

/** @hime5 kiridashi.ids.scene-id */
export const SceneId = Schema.String.check(Schema.isPattern(/^scn_[0-9A-HJKMNP-TV-Z]{26}$/u)).pipe(
  Schema.brand("SceneId"),
  Schema.annotate({ identifier: "SceneId" }),
);

/** @hime5 kiridashi.ids.chunk-id */
export const ChunkId = Schema.String.check(Schema.isPattern(/^chk_[0-9A-HJKMNP-TV-Z]{26}$/u)).pipe(
  Schema.brand("ChunkId"),
  Schema.annotate({ identifier: "ChunkId" }),
);

/** @hime5 kiridashi.ids.island-id */
export const IslandId = Schema.String.check(Schema.isPattern(/^isl_[0-9A-HJKMNP-TV-Z]{26}$/u)).pipe(
  Schema.brand("IslandId"),
  Schema.annotate({ identifier: "IslandId" }),
);

/** @hime5 kiridashi.ids.avatar-blob-id */
export const AvatarBlobId = Schema.String.check(Schema.isPattern(ULID_PATTERN)).pipe(
  Schema.brand("AvatarBlobId"),
  Schema.annotate({ identifier: "AvatarBlobId" }),
);

/** @hime5 kiridashi.ids.blake3-hex */
export const Blake3Hex = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/u)).pipe(
  Schema.brand("Blake3Hex"),
  Schema.annotate({ identifier: "Blake3Hex" }),
);

/** @hime5 kiridashi.ids.non-negative-ms */
export const NonNegativeMs = Schema.Int.check(Schema.isGreaterThanOrEqualTo(ZERO));

/** @hime5 kiridashi.ids.positive-int */
export const PositiveInt = Schema.Int.check(Schema.isGreaterThan(ZERO));

/** @hime5 kiridashi.ids.unit-score */
export const UnitScore = Schema.Finite.check(
  Schema.isGreaterThanOrEqualTo(ZERO),
  Schema.isLessThanOrEqualTo(ONE),
);

/** @hime5 kiridashi.ids.padding-ms */
export const PaddingMs = Schema.Int.check(
  Schema.isGreaterThanOrEqualTo(ZERO),
  Schema.isLessThanOrEqualTo(PADDING_LIMIT_MS),
);

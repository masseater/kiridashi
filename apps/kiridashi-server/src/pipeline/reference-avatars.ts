import { ONE } from "@kiridashi/studio-schema";
import type { AvatarBlobId, AvatarSlot, VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, pipe } from "effect";

import { listCharacters } from "#/db/index.ts";
import { Blob, pathOfBlob } from "#/storage/index.ts";

import { REFERENCE_SLOTS } from "./avatar-tile.ts";
import { MediaTools } from "./media-tools.ts";
import { inputFile, stagedPath } from "./stage-job.ts";

/** @hime5 kiridashi.pipeline.pictured */
type Pictured = Readonly<{
  legend: Omit<typeof AvatarSlot.Type, "slotNumber">;
  avatarBlobId: typeof AvatarBlobId.Type;
}>;

const picturedCast = Effect.fn(function* picturedCast(videoId: typeof VideoId.Type) {
  const characters = yield* listCharacters(videoId);
  return pipe(
    characters,
    Arr.flatMap(({ characterId, name, avatarBlobId }): readonly Pictured[] =>
      pipe(
        Option.fromNullOr(avatarBlobId),
        Option.map((found) => ({ legend: { characterId, name }, avatarBlobId: found })),
        Option.toArray,
      ),
    ),
    Arr.take(REFERENCE_SLOTS),
  );
});

/** @stability unstable */
export const referenceAvatars = Effect.fn(function* referenceAvatars(videoId: typeof VideoId.Type) {
  const cast = yield* picturedCast(videoId);
  if (Arr.isReadonlyArrayEmpty(cast)) {
    return { tile: Option.none(), legend: [] };
  }
  const tools = yield* MediaTools;
  const images = yield* Effect.forEach(
    cast,
    ({ avatarBlobId }) => pathOfBlob(Blob.Avatar({ avatarBlobId })),
    { concurrency: 1 },
  );
  const target = yield* stagedPath;
  yield* tools.tileAvatars({ images, target });
  const tile = yield* inputFile("avatars.webp", target);
  return {
    tile: Option.some(tile),
    legend: pipe(
      cast,
      Arr.map(({ legend: { characterId, name } }, index) => ({
        slotNumber: index + ONE,
        characterId,
        name,
      })),
    ),
  };
});

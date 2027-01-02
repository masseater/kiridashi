import type { AvatarBlobId, UtteranceId, VideoId } from "@kiridashi/studio-schema";
import { Array as Arr, Data, String as Str, pipe } from "effect";

/** @hime5 kiridashi.storage.pool-path */
const POOL_PATH = /^blobs\/(?:work|utterances|characters|\.tmp)\/[A-Za-z0-9_.-]+$/u;

/** @hime5 kiridashi.storage.work-file */
const WORK_FILE = /^(?:audio\.flac|vocals\.flac|vocal_chunk_\d+\.flac|scenes\/\d+\.proxy\.mp4)$/u;

/** @hime5 kiridashi.storage.pool-depth */
const POOL_DEPTH = 3;

/** @hime5 kiridashi.storage.blob-key */
export type BlobKey = Data.TaggedEnum<{
  Audio: { readonly videoId: typeof VideoId.Type };
  Vocals: { readonly videoId: typeof VideoId.Type };
  VocalChunk: { readonly videoId: typeof VideoId.Type; readonly index: number };
  SceneProxy: { readonly videoId: typeof VideoId.Type; readonly index: number };
  Avatar: { readonly avatarBlobId: typeof AvatarBlobId.Type };
  Vocal: { readonly utteranceId: typeof UtteranceId.Type };
  Thumb: { readonly utteranceId: typeof UtteranceId.Type };
  Clip: { readonly utteranceId: typeof UtteranceId.Type };
}>;

/** @hime5 kiridashi.storage.blob-key-constructors */
export const Blob = Data.taggedEnum<BlobKey>();

export const isBlobPath = (path: string): boolean => {
  const [pool, inner] = pipe(path, Str.split("/"), Arr.splitAt(POOL_DEPTH));
  const isPool = POOL_PATH.test(Arr.join(pool, "/"));
  if (pipe(pool, Arr.contains("work")) && Arr.isArrayNonEmpty(inner)) {
    return isPool && WORK_FILE.test(Arr.join(inner, "/"));
  }
  return isPool && Arr.isArrayEmpty(inner);
};

/** @hime5 kiridashi.storage.blob-path */
export const blobPath = Blob.$match({
  Audio: ({ videoId }) => `blobs/work/${videoId}/audio.flac`,
  Vocals: ({ videoId }) => `blobs/work/${videoId}/vocals.flac`,
  VocalChunk: ({ videoId, index }) => `blobs/work/${videoId}/vocal_chunk_${String(index)}.flac`,
  SceneProxy: ({ videoId, index }) => `blobs/work/${videoId}/scenes/${String(index)}.proxy.mp4`,
  Avatar: ({ avatarBlobId }) => `blobs/characters/${avatarBlobId}.webp`,
  Vocal: ({ utteranceId }) => `blobs/utterances/${utteranceId}.vocal.wav`,
  Thumb: ({ utteranceId }) => `blobs/utterances/${utteranceId}.webp`,
  Clip: ({ utteranceId }) => `blobs/utterances/${utteranceId}.clip.mp4`,
});

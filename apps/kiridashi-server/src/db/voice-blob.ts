import { Option, pipe } from "effect";

/** @hime5 kiridashi.db.voice */
export type Voice = Readonly<Float32Array>;

export const voiceFromBytes = (bytes: Readonly<Uint8Array>): Voice =>
  new Float32Array(Uint8Array.from(bytes).buffer);

export const bytesOfVoice = (voice: Voice): Uint8Array =>
  new Uint8Array(Float32Array.from(voice).buffer);

export const bytesOrNull = (voice: Option.Option<Voice>): Uint8Array | null =>
  pipe(voice, Option.map(bytesOfVoice), Option.getOrNull);

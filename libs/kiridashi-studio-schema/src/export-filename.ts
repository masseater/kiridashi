import { Array as Arr, Option, String as Str, pipe } from "effect";

import { INDEX_WIDTH, ONE, TWO } from "./numbers.ts";

/** @hime5 kiridashi.export.reserved-characters */
const RESERVED_CHARACTERS = /[<>:"/\\|?*\p{Cc}\p{Cf}]/gu;

/** @hime5 kiridashi.export.white-space */
const WHITE_SPACE = /\s+/gu;

/** @hime5 kiridashi.export.trailing-dots */
const TRAILING_DOTS = /[. ]+$/u;

/** @hime5 kiridashi.export.reserved-device-name */
const RESERVED_DEVICE_NAME = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/iu;

/** @hime5 kiridashi.export.transcript-head-length */
const TRANSCRIPT_HEAD_LENGTH = 24;

/** @hime5 kiridashi.export.character-name-length */
const CHARACTER_NAME_LENGTH = 80;

/** @hime5 kiridashi.export.unassigned-folder */
const UNASSIGNED_FOLDER = "未割当";

/** @hime5 kiridashi.export.empty-transcript */
const EMPTY_TRANSCRIPT = "セリフなし";

/** @hime5 kiridashi.export.extension-of */
const EXTENSION_OF = { vocal_wav: "wav", video_mp4: "mp4" } as const;

/** @hime5 kiridashi.export.second-ms */
const SECOND_MS = 1000;

/** @hime5 kiridashi.export.minute-seconds */
const MINUTE_SECONDS = 60;

/** @hime5 kiridashi.export.target */
export type ExportTarget = Readonly<{
  characterName: string;
  utteranceIndex: number;
  startMs: number;
  transcript: string;
  format: keyof typeof EXTENSION_OF;
}>;

/** @hime5 kiridashi.export.path */
export type ExportPath = Readonly<{ folder: string; file: string }>;

const headOf = (text: string, length: number): string =>
  pipe(
    Array.from(new Intl.Segmenter("ja").segment(text), ({ segment }) => segment),
    Arr.take(length),
    Arr.join(""),
  );

const withoutDeviceName = (name: string): string => {
  if (RESERVED_DEVICE_NAME.test(name)) {
    return `_${name}`;
  }
  return name;
};

const safeNameOf = (text: string, length: number): Option.Option<string> => {
  const cleaned = pipe(
    text,
    Str.normalize("NFC"),
    Str.replaceAll(RESERVED_CHARACTERS, " "),
    Str.replaceAll(WHITE_SPACE, " "),
    Str.trim,
  );
  return pipe(
    headOf(cleaned, length),
    Str.replace(TRAILING_DOTS, ""),
    Option.liftPredicate(Str.isNonEmpty),
    Option.map(withoutDeviceName),
  );
};

const clockOf = (ms: number): string => {
  const seconds = Math.floor(ms / SECOND_MS);
  return pipe(
    [Math.floor(seconds / MINUTE_SECONDS), seconds % MINUTE_SECONDS],
    Arr.map((part) => pipe(String(part), Str.padStart(TWO, "0"))),
    Arr.join(""),
  );
};

export const exportFilename = (target: ExportTarget): ExportPath => {
  const sequence = pipe(String(target.utteranceIndex + ONE), Str.padStart(INDEX_WIDTH, "0"));
  const head = pipe(
    safeNameOf(target.transcript, TRANSCRIPT_HEAD_LENGTH),
    Option.getOrElse(() => EMPTY_TRANSCRIPT),
  );
  return {
    folder: pipe(
      safeNameOf(target.characterName, CHARACTER_NAME_LENGTH),
      Option.getOrElse(() => UNASSIGNED_FOLDER),
    ),
    file: `${sequence}_${clockOf(target.startMs)}_${head}.${EXTENSION_OF[target.format]}`,
  };
};

/** @hime5 kiridashi.studio-schema.export-filename */
export const ExportFilename = { exportFilename };

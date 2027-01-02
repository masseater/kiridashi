import { ExportFilename } from "@kiridashi/studio-schema";
import { Effect, Option, String as Str, pipe } from "effect";

import { findCharacter } from "#/db/index.ts";
import type { Utterance } from "#/db/index.ts";

import type { ExportFormat } from "./clip-files.ts";

/** @hime5 kiridashi.http.named-line */
export type NamedLine = Readonly<{
  characterName: string;
  path: ReturnType<typeof ExportFilename.exportFilename>;
}>;

/** @stability unstable */
export const nameLine = Effect.fn(function* nameLine(
  { characterId, utteranceIndex, startMs, transcript }: Utterance,
  format: ExportFormat,
) {
  const characterName = yield* pipe(
    Option.fromNullOr(characterId),
    Option.match({
      onNone: () => Effect.succeed(""),
      onSome: (id) =>
        pipe(
          findCharacter(id),
          Effect.map(({ name }) => name),
        ),
    }),
  );
  const path = ExportFilename.exportFilename({
    characterName,
    utteranceIndex,
    startMs,
    transcript,
    format,
  });
  return { characterName, path } satisfies NamedLine;
});

export const attachment = (filename: string): string => {
  const encoded = pipe(
    encodeURIComponent(filename),
    Str.replaceAll("'", "%27"),
    Str.replaceAll("(", "%28"),
    Str.replaceAll(")", "%29"),
    Str.replaceAll("*", "%2A"),
  );
  return `attachment; filename*=UTF-8''${encoded}`;
};

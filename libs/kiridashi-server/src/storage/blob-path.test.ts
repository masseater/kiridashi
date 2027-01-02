import { expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { isBlobPath } from "./blob-path.ts";

/** @hime5 kiridashi.storage.test.plain-name */
const PlainName = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,40}$/u));

it.prop("英数字の識別子だけの置き場所を受け付ける", [PlainName], ([name]) => {
  expect(isBlobPath(`blobs/utterances/${name}.vocal.wav`)).toBe(true);
});

it.each([
  "blobs/utterances/勇者_こんにちは.wav",
  "blobs/utterances/a/b.wav",
  "blobs/characters/../../secret.webp",
  "blobs/other/a.wav",
  "/blobs/work/a.flac",
  "blobs/work/",
  String.raw`blobs\work\a.flac`,
])("名前や階層の混ざった %s を拒む", (path) => {
  expect(isBlobPath(path)).toBe(false);
});

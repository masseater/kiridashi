import { expect, layer } from "@effect/vitest";
import {
  holdCommands,
  ledgerNow,
  linesOf,
  openStudio,
  placesNow,
  releaseCommands,
  until,
} from "@kiridashi/imagined/screen";
import { ONE, ZERO } from "@kiridashi/studio-schema";
import { Effect, String as Str, pipe } from "effect";
import { FetchHttpClient } from "effect/http";

import { STUDIO_PAGE } from "./studio-page.ts";

type StudioScreen = Effect.Success<ReturnType<typeof openStudio>>;

const rename = Effect.fn(function* rename(studio: StudioScreen) {
  yield* studio.click("赤い外套の剣士 の名前を変える");
  yield* studio.write("キャラクターの名前", "緋色の騎士");
  yield* studio.press("{Enter}");
  yield* studio.click("緋色の騎士 のセリフだけを表示");
});

/** @hime5 kiridashi-web.tests.edit-while-held */
const editWhileHeld = Effect.gen(function* editWhileHeld_() {
  const studio = yield* openStudio(STUDIO_PAGE);
  const before = yield* ledgerNow;
  const line = studio.current();
  yield* holdCommands;
  yield* studio.press("2");
  yield* rename(studio);
  const rowText = (): string => studio.textOf(`li[data-key=${line}]`);
  yield* until(() => pipe(rowText(), Str.includes("緋色の騎士")));
  return { before, held: yield* ledgerNow, line, count: studio.textOf("output") };
});

layer(FetchHttpClient.layer, { excludeTestServices: true })("the built Clip Studio", (it) => {
  it.effect("shows a new speaker and a new name before the server answers, and moves no file", () =>
    Effect.gen(function* speakers() {
      const places = yield* placesNow;
      const { before, held, line, count } = yield* editWhileHeld;
      yield* releaseCommands;
      const saved = yield* pipe(
        ledgerNow,
        Effect.repeat({ until: (now) => linesOf(now, "緋色の騎士").length > ZERO }),
      );
      const moved = yield* placesNow;
      const shown = linesOf(before, "赤い外套の剣士").length + ONE;

      expect(held).toStrictEqual(before);
      expect(count).toBe(`${String(shown)} / 2,000 件`);
      expect(linesOf(saved, "緋色の騎士")).toContain(line);
      expect(moved).toStrictEqual(places);
    }),
  );
});

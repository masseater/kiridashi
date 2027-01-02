import { expect, layer } from "@effect/vitest";
import { fileNameAt, ledgerNow, openStudio, placesNow } from "@kiridashi/imagined/screen";
import { Array as Arr, Effect, String as Str, pipe } from "effect";
import { FetchHttpClient } from "effect/http";

import { STUDIO_PAGE } from "./studio-page.ts";

type StudioScreen = Effect.Success<ReturnType<typeof openStudio>>;

/** @hime5 kiridashi-web.tests.name-in-place */
const NAME_IN_PLACE = /[^\w ./-]/u;

const rename = Effect.fn(function* rename(studio: StudioScreen) {
  yield* studio.click("快活な少女 のセリフだけを表示");
  yield* studio.click("快活な少女 の名前を変える");
  yield* studio.write("キャラクターの名前", "風読みの娘");
  yield* studio.press("{Enter}");
});

const rewrite = Effect.fn(function* rewrite(studio: StudioScreen) {
  yield* studio.press("e");
  yield* studio.write("セリフ", "風が変わった");
  yield* studio.press("{Enter}");
  yield* pipe(
    ledgerNow,
    Effect.repeat({
      until: ({ utterances }) =>
        pipe(
          utterances,
          Arr.some(({ transcript }) => transcript === "風が変わった"),
        ),
    }),
  );
});

layer(FetchHttpClient.layer, { excludeTestServices: true })("the built Clip Studio", (it) => {
  it.effect("names an export after the character and the words of that moment", () =>
    Effect.gen(function* exported() {
      const studio = yield* openStudio(STUDIO_PAGE);
      yield* rename(studio);
      yield* rewrite(studio);
      const name = yield* fileNameAt(studio.linkOf("WAV を保存"));
      const places = yield* placesNow;
      const named = pipe(
        places,
        Arr.filter((place) => NAME_IN_PLACE.test(place)),
      );

      expect(pipe(name, Str.includes("風読みの娘"))).toBe(true);
      expect(pipe(name, Str.includes("風が変わった"))).toBe(true);
      expect(named).toStrictEqual([]);
    }),
  );
});

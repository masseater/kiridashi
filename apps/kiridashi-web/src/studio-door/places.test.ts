import { expect, layer } from "@effect/vitest";
import { openStudio, overviewNow, until } from "@kiridashi/imagined/screen";
import { Effect, pipe } from "effect";
import { FetchHttpClient } from "effect/http";

import { STUDIO_PAGE } from "./studio-page.ts";

/** @hime5 kiridashi-web.tests.chosen-place */
const CHOSEN_PLACE = "[aria-label=音源分離] [aria-checked=true]";

/** @hime5 kiridashi-web.tests.switch-place */
const switchPlace = pipe(
  Effect.gen(function* switchPlace_() {
    const studio = yield* openStudio(STUDIO_PAGE);
    const before = studio.textOf(CHOSEN_PLACE);
    yield* studio.choose("音源分離", "Colab");
    yield* until(() => studio.textOf(CHOSEN_PLACE) === "Colab");
    yield* pipe(
      overviewNow,
      Effect.repeat({ until: ({ settings }) => settings.routing.separate === "colab" }),
    );
    return before;
  }),
  Effect.scoped,
);

layer(FetchHttpClient.layer, { excludeTestServices: true })("the built Clip Studio", (it) => {
  it.effect("keeps the place of each stage after the page is opened again", () =>
    Effect.gen(function* places() {
      const before = yield* switchPlace;
      const studio = yield* openStudio(STUDIO_PAGE);
      const after = studio.textOf(CHOSEN_PLACE);

      expect([before, after]).toStrictEqual(["Local (RTX 3080)", "Colab"]);
    }),
  );
});

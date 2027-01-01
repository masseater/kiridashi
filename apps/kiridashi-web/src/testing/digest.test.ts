import { expect, layer } from "@effect/vitest";
import { Array as Arr, Effect, pipe } from "effect";
import { FetchHttpClient } from "effect/http";

import { ledgerNow, linesOf } from "./ask-studio.ts";
import { openStudio, until } from "./open-studio.ts";

/** @hime5 kiridashi-web.tests.digest-length */
const DIGEST_LENGTH = 4;

layer(FetchHttpClient.layer, { excludeTestServices: true })("the built Clip Studio", (it) => {
  it.effect("plays the filtered lines one after another", () =>
    Effect.gen(function* digest() {
      const studio = yield* openStudio;
      const ledger = yield* ledgerNow;
      const queue = pipe(linesOf(ledger, "落ち着いた語り手"), Arr.take(DIGEST_LENGTH));
      const arrival = (line: string): Effect.Effect<string> =>
        pipe(
          until(() => studio.current() === line && !studio.media("video").paused),
          Effect.as(line),
        );
      yield* studio.click("落ち着いた語り手 のセリフだけを表示");
      yield* studio.choose("再生のしかた", "連続再生（仮想ダイジェスト）");
      yield* studio.press(" ");
      const visited = yield* Effect.forEach(queue, arrival, { concurrency: 1 });

      expect(visited).toStrictEqual(queue);
    }),
  );
});

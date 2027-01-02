import { expect, layer } from "@effect/vitest";
import { Effect, Option } from "effect";
import { FetchHttpClient } from "effect/http";
import { http } from "msw/http";
import { setupServer } from "msw/node";
import { afterAll, beforeAll } from "vite-plus/test";

import { releasedWorker } from "./released-worker.ts";

/** @hime5 kiridashi.colab.released-worker-test.network */
const network = setupServer(
  http.get("https://api.github.com/repos/masseater/kiridashi/releases/tags/:tag", ({ params }) =>
    Response.json({
      assets: [
        {
          name: "kiridashi-windows-x86_64.zip",
          browser_download_url: "https://example.com/windows.zip",
          digest: "sha256:aa",
        },
        {
          name: "kiridashi-worker-linux-x86_64.tar.gz",
          browser_download_url: `https://example.com/${String(params["tag"])}.tar.gz`,
          digest: "sha256:bb",
        },
      ],
    }),
  ),
);

beforeAll(() => {
  network.listen({ onUnhandledFrame: "error" });
});

afterAll(() => {
  network.close();
});

layer(FetchHttpClient.layer)("releasedWorker", (it) => {
  it.effect(
    "同じ版のリリースから Linux 版のワーカーの場所と SHA-256 を取り出す",
    Effect.fn(function* findsWorker() {
      const worker = yield* releasedWorker("kiridashi-studio-v0.1.0");

      expect(worker).toStrictEqual(
        Option.some({
          archiveUrl: "https://example.com/kiridashi-studio-v0.1.0.tar.gz",
          sha256: "bb",
        }),
      );
    }),
  );
});

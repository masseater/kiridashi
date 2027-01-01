import { expect, layer } from "@effect/vitest";
import { Effect, FileSystem, Option, String as Str, pipe } from "effect";
import { http } from "msw/http";
import { setupServer } from "msw/node";
import { afterAll, beforeAll } from "vite-plus/test";

import { FinishedStudio, FinishedStudioLive, START_TIMEOUT } from "./finished-studio.ts";

/** @hime5 kiridashi.http.test.network */
const network = setupServer(
  http.post("https://oauth2.googleapis.com/token", () =>
    Response.json({
      access_token: "imagined-access",
      refresh_token: "imagined-refresh",
      expires_in: 3600,
    }),
  ),
);

beforeAll(() => {
  network.listen({ onUnhandledFrame: "error" });
});

afterAll(() => {
  network.close();
});

/** @hime5 kiridashi.http.test.rejected */
const REJECTED = 422;

const locationOf = (response: Response): Option.Option<URL> =>
  pipe(
    Option.fromNullOr(response.headers.get("location")),
    Option.map((location) => new URL(location, "http://127.0.0.1:4319")),
  );

/** @hime5 kiridashi-server.http.colab-routes-test.sign-in-twice */
const signInTwice = Effect.gen(function* signInTwice_() {
  const { get } = yield* FinishedStudio;
  const leaving = yield* get("/api/colab/sign-in");
  const google = yield* pipe(locationOf(leaving), Effect.fromOption);
  const callback = `/api/colab/callback?code=abc&state=${google.searchParams.get("state")}`;
  const back = yield* get(callback);
  const again = yield* get(callback);
  return { google, back, again };
});

layer(FinishedStudioLive, { excludeTestServices: true, timeout: START_TIMEOUT })("Colab", (it) => {
  it.effect(
    "サインインの戻りを 1 度だけ受け付け、トークンを読める形では残さない",
    Effect.fn(function* signsIn() {
      const fs = yield* FileSystem.FileSystem;
      const { root } = yield* FinishedStudio;
      const { google, back, again } = yield* signInTwice;
      const stored = yield* fs.readFileString(`${root}/colab.tokens`);

      expect(google.searchParams.get("code_challenge_method")).toBe("S256");
      expect(
        pipe(
          locationOf(back),
          Option.map(({ pathname }) => pathname),
        ),
      ).toStrictEqual(Option.some("/"));
      expect(again.status).toBe(REJECTED);
      expect(pipe(stored, Str.includes("imagined"))).toBe(false);
    }),
  );
});

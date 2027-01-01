import { browserTest } from "@r_masseater/msch/browser-test";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { plover } from "@r_masseater/plover/vite";
import { lapse } from "@r_masseater/workers-otel/lapse";
import { defineConfig } from "vite-plus";

import { serveStudio } from "./src/studio-door/index.ts";
import { theme } from "./src/theme.ts";

const { test } = browserTest({ width: 1600, height: 1000 });

export default defineConfig(() => ({
  msch: {
    fallow: { entry: ["src/testing/*.ts"], allowImports: ["libs", "apps/kiridashi-server"] },
  },
  plugins: [
    lapse(),
    serveStudio(),
    plover({
      name: "kiridashi",
      theme,
      visibility: {
        origin: "https://kiridashi.localhost",
        image: "/icon-512.png",
        indexed: false,
        routes: ["/"],
      },
      optOut: { login: "The studio runs on the owner's own computer" },
    }),
  ],
  test: { ...test, include: ["src/**/*.test.ts"], fileParallelism: false, testTimeout: 120_000 },
  run: {
    tasks: {
      build: { command: "vp build", cache: lockedCache() },
      test: { command: "vp test run", cache: lockedCache() },
    },
  },
}));

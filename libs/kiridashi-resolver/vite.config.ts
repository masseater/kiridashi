import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { lapse } from "@r_masseater/workers-otel/lapse";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [lapse()],
  msch: {
    fallow: { entry: ["src/testing/*.ts"] },
    dependencies: {
      "the Claude Agent SDK takes the input of its tools only as zod schemas": {
        dependencies: ["zod"],
      },
    },
  },
  run: { tasks: { test: { command: "vp test run", cache: lockedCache() } } },
});

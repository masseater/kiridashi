import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { lapse } from "@r_masseater/workers-otel/lapse";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [lapse()],
  msch: { fallow: { entry: ["src/testing/*.ts"] } },
  run: {
    tasks: {
      test: { command: "vp test run", cache: lockedCache() },
      studio: { command: "node bin/kiridashi.ts", cache: false },
      "studio:debug": {
        command:
          "node bin/kiridashi.ts --port 4320 --data-dir ../../.cache/studio --worker ../../.cache/target/debug/kiridashi-worker",
        cache: false,
      },
    },
  },
});

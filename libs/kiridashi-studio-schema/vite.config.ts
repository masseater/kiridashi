import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { lapse } from "@r_masseater/workers-otel/lapse";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [lapse()],
  run: { tasks: { test: { command: "vp test run", cache: lockedCache() } } },
});

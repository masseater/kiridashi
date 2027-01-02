import { cargoInputs } from "@r_masseater/msch/cargo-inputs";
import { lockedCache } from "@r_masseater/msch/locked-inputs";
import { defineConfig } from "vite-plus";

/** @hime5 kiridashi-worker.vite.config.cache */
const cache = {
  input: [...(await cargoInputs({ directory: import.meta.dirname, extras: [] }))],
  output: [],
};

export default defineConfig({
  run: {
    tasks: {
      codegen: { command: "node bin/codegen.ts", cache: false },
      "build-folder": { command: "node bin/build-folder.ts", cache: false },
      verify: { command: "node bin/codegen.ts --check", cache: lockedCache() },
      "cargo-test": {
        command: "cargo nextest run -p kiridashi-worker --no-tests=pass",
        cache,
      },
    },
  },
});

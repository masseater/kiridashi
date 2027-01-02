import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      studio: { command: "node bin/kiridashi.ts", cache: false },
      "studio:debug": {
        command:
          "node bin/kiridashi.ts --port 4320 --data-dir ../../.cache/studio --worker ../../.cache/target/debug/kiridashi-worker",
        cache: false,
      },
    },
  },
});

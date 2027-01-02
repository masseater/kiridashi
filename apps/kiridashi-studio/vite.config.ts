import { defineConfig } from "vite-plus";

/** @hime5 kiridashi-studio.vite.config.pages */
const pages = ["kiridashi-web#build"];

export default defineConfig({
  pack: {
    entry: ["bin/launch.ts"],
    platform: "node",
    dts: false,
    deps: {
      alwaysBundle: [/^(?!node:|@anthropic-ai\/claude-agent-sdk)/u],
      neverBundle: ["@anthropic-ai/claude-agent-sdk"],
      onlyBundle: false,
    },
  },
  run: {
    tasks: {
      studio: { command: "node bin/kiridashi.ts", cache: false },
      "studio:debug": {
        command:
          "node bin/kiridashi.ts --port 4320 --data-dir ../../.cache/studio --worker ../../.cache/target/debug/kiridashi-worker",
        cache: false,
      },
      "release:linux": { command: "node bin/release.ts linux-x86_64", cache: false },
      "release:windows": {
        command: "vp pack && node bin/release.ts windows-x86_64",
        dependsOn: pages,
        cache: false,
      },
      "release:check:windows": { command: "node bin/check-release.ts", cache: false },
    },
  },
});

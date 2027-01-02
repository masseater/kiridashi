import { defineConfig } from "@r_masseater/msch";
import { lapse, withOtelEnv } from "@r_masseater/workers-otel/lapse";

export default defineConfig(
  withOtelEnv({
    plugins: [lapse()],
    msch: {
      usage: { endpoint: "https://telemetry.masseater.dev" },
    },
    run: { cache: { remote: { url: "https://task-cache.masseater.dev/projects" } } },
  }),
);

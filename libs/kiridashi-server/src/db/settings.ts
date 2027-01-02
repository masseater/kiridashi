import { AppRouting, DEFAULT_STAGE_ROUTING } from "@kiridashi/studio-schema";
import { Effect, Option, Schema, Struct, pipe } from "effect";
import { SqlClient } from "effect/sql";

import { encodeRow, now, readFirst, write } from "./query.ts";

/** @hime5 kiridashi.db.settings-row */
const SettingsRow = Schema.Struct({
  routingJson: Schema.fromJsonString(
    Schema.Struct({
      ...AppRouting.fields.routing.fields,
      autoFallbackToLocal: AppRouting.fields.autoFallbackToLocal,
    }),
  ),
  colabGpuPreference: AppRouting.fields.colabGpuPreference,
});

/** @hime5 kiridashi.db.default-settings */
const DEFAULT_SETTINGS = {
  routing: DEFAULT_STAGE_ROUTING,
  colabGpuPreference: "A100",
  autoFallbackToLocal: true,
} as const satisfies typeof AppRouting.Type;

/**
 * @stability unstable
 * @hime5 kiridashi-server.db.settings.read-settings
 */
export const readSettings = Effect.gen(function* readSettings() {
  const sql = yield* SqlClient.SqlClient;
  const row = yield* readFirst(SettingsRow, sql`SELECT * FROM app_settings`);
  return pipe(
    row,
    Option.match({
      onNone: (): typeof AppRouting.Type => DEFAULT_SETTINGS,
      onSome: ({ routingJson, colabGpuPreference }): typeof AppRouting.Type => ({
        routing: pipe(routingJson, Struct.omit(["autoFallbackToLocal"])),
        colabGpuPreference,
        autoFallbackToLocal: routingJson.autoFallbackToLocal,
      }),
    }),
  );
});

/** @stability unstable */
export const saveSettings = Effect.fn(function* saveSettings({
  routing,
  colabGpuPreference,
  autoFallbackToLocal,
}: typeof AppRouting.Type) {
  const sql = yield* SqlClient.SqlClient;
  const updatedAt = yield* now;
  const row = yield* encodeRow(SettingsRow, {
    routingJson: { ...routing, autoFallbackToLocal },
    colabGpuPreference,
  });
  yield* write(
    sql`INSERT OR REPLACE INTO app_settings ${sql.insert({ singletonId: 1, ...row, updatedAt })}`,
  );
});

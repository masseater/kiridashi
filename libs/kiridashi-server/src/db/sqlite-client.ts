import { SqliteClient, SqliteMigrator } from "@effect/sql-sqlite-node";
import { Effect, Layer, String as Str, pipe } from "effect";
import type { SqlError } from "effect/sql";
import { Migrator, SqlClient } from "effect/sql";

import { createLedger } from "./schema.ts";

/** @hime5 kiridashi.db.busy-timeout */
const BUSY_TIMEOUT = "5 seconds";

/** @hime5 kiridashi.db.pragmas */
const pragmas = Layer.effectDiscard(
  Effect.gen(function* pragmas_() {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`PRAGMA synchronous = NORMAL`;
    yield* sql`PRAGMA foreign_keys = ON`;
  }),
);

/** @hime5 kiridashi.db.migrations */
const migrations = SqliteMigrator.layer({
  loader: Migrator.fromRecord({ "0001_create_ledger": createLedger }),
});

/** @stability unstable */
export const sqliteLedger = (
  filename: string,
): Layer.Layer<SqlClient.SqlClient, SqlError.SqlError | Migrator.MigrationError> =>
  pipe(
    Layer.mergeAll(migrations, pragmas),
    Layer.provideMerge(
      SqliteClient.layer({
        filename,
        busyTimeout: BUSY_TIMEOUT,
        transformQueryNames: Str.camelToSnake,
        transformResultNames: Str.snakeToCamel,
      }),
    ),
  );

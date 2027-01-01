import { Array as Arr, Clock, Effect, Schema, pipe } from "effect";
import type { Option } from "effect";
import { SqlClient, SqlError } from "effect/sql";
import type { Statement } from "effect/sql";

import { LedgerError } from "#/ledger-error.ts";

const unreadable = ({ message }: Readonly<{ message: string }>): LedgerError =>
  LedgerError.make({ message: `台帳を読み書きできない: ${message}` });

/** @stability unstable */
export const write = <Row>(statement: Statement.Statement<Row>): Effect.Effect<void, LedgerError> =>
  pipe(statement, Effect.asVoid, Effect.mapError(unreadable));

/** @stability unstable */
export const readAll = <Row extends Schema.ConstraintDecoder<unknown>>(
  row: Row,
  statement: Statement.Statement<object>,
): Effect.Effect<readonly Row["Type"][], LedgerError> => {
  const decodeRows = pipe(row, Schema.Array, Schema.decodeUnknownEffect);
  return pipe(statement, Effect.flatMap(decodeRows), Effect.mapError(unreadable));
};

/** @stability unstable */
export const readFirst = <Row extends Schema.ConstraintDecoder<unknown>>(
  row: Row,
  statement: Statement.Statement<object>,
): Effect.Effect<Option.Option<Row["Type"]>, LedgerError> =>
  pipe(readAll(row, statement), Effect.map(Arr.head));

export const encodeRow = <Row extends Schema.ConstraintCodec<unknown, unknown>>(
  row: Row,
  value: Row["Type"],
): Effect.Effect<Row["Encoded"], LedgerError> =>
  pipe(value, Schema.encodeEffect(row), Effect.mapError(unreadable));

/** @stability unstable */
export const atomically = <Value, Err, Req>(
  change: Effect.Effect<Value, Err, Req>,
): Effect.Effect<Value, Err | LedgerError, Req | SqlClient.SqlClient> =>
  Effect.gen(function* atomically_() {
    const sql = yield* SqlClient.SqlClient;
    return yield* pipe(
      change,
      sql.withTransaction,
      Effect.catchIf(SqlError.isSqlError, (error) => pipe(error, unreadable, Effect.fail)),
    );
  });

/** @hime5 kiridashi.db.now */
export const now = Clock.currentTimeMillis;

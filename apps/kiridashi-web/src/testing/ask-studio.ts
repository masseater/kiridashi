import { StudioOverview, VideoLedger } from "@kiridashi/studio-schema";
import { Array as Arr, Effect, Option, Schema, pipe } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

const ask = <Value>(
  path: string,
  schema: Schema.ConstraintDecoder<Value>,
): Effect.Effect<Value, never, HttpClient.HttpClient> =>
  pipe(
    HttpClient.get(path),
    Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
    Effect.orDie,
  );

/**
 * @hime5 kiridashi-web.testing.overview-now
 * @stability experimental
 */
export const overviewNow = ask("/api/overview", StudioOverview);

/**
 * @hime5 kiridashi-web.testing.ledger-now
 * @stability experimental
 */
export const ledgerNow = ask("/api/videos/vid_00000000000000000000000000/ledger", VideoLedger);

/**
 * @hime5 kiridashi-web.testing.places-now
 * @stability experimental
 */
export const placesNow = ask("/__studio/places", Schema.Array(Schema.String));

/**
 * @hime5 kiridashi-web.testing.stream-statuses
 * @stability experimental
 */
export const streamStatuses = pipe(
  ask("/__studio/streams", Schema.Array(Schema.Int)),
  Effect.map(Arr.dedupe),
);

/**
 * @hime5 kiridashi-web.testing.release-commands
 * @stability experimental
 */
export const releaseCommands = ask("/__studio/release", Schema.Boolean);

/**
 * @hime5 kiridashi-web.testing.hold-commands
 * @stability experimental
 */
export const holdCommands = Effect.acquireRelease(
  ask("/__studio/hold", Schema.Boolean),
  () => releaseCommands,
);

/** @stability experimental */
export const fileNameAt = (path: string): Effect.Effect<string, never, HttpClient.HttpClient> =>
  pipe(
    HttpClient.get(path),
    Effect.map(({ headers }) => Option.fromNullishOr(headers["content-disposition"])),
    Effect.map(
      Option.match({ onNone: () => "", onSome: (encoded) => decodeURIComponent(encoded) }),
    ),
    Effect.orDie,
  );

/** @stability experimental */
export const linesOf = (
  { characters, utterances }: typeof VideoLedger.Type,
  name: string,
): readonly string[] => {
  const ids: readonly string[] = pipe(
    characters,
    Arr.filter((character) => character.name === name),
    Arr.map(({ characterId }) => characterId),
  );
  return pipe(
    utterances,
    Arr.filter(({ characterId }) => pipe(ids, Arr.contains(characterId ?? ""))),
    Arr.map(({ utteranceId }) => utteranceId),
  );
};

import { Effect, Option, Schema, pipe } from "effect";
import { Command, Mount } from "effect/ui";

import { StorageRefused } from "./storage-refused.ts";
import { FRESH, Prefs } from "./studio-model.ts";

/** @hime5 kiridashi-web.studio.prefs-key */
const PREFS_KEY = "kiridashi.prefs";

/** @hime5 kiridashi-web.studio.prefs-json */
const PrefsJson = Schema.fromJsonString(Prefs);

/** @hime5 kiridashi-web.studio.decode-prefs */
const decodePrefs = Schema.decodeUnknownEffect(PrefsJson);

/** @hime5 kiridashi-web.studio.fresh-prefs */
const FRESH_PREFS = { isAdvancing: FRESH.isAdvancing, pins: FRESH.pins } as const;

/** @hime5 kiridashi-web.studio.stored-prefs */
const storedPrefs = pipe(
  Effect.try({
    try: () => globalThis.localStorage.getItem(PREFS_KEY),
    catch: (cause) => StorageRefused.make({ cause }),
  }),
  Effect.map(Option.fromNullOr),
  Effect.flatMap(
    Option.match({
      onNone: () => Effect.succeed(FRESH_PREFS),
      onSome: decodePrefs,
    }),
  ),
  Effect.tapError((refusal) => Effect.logWarning("画面の設定を読めない", refusal)),
  Effect.orElseSucceed(() => FRESH_PREFS),
);

/**
 * @hime5 kiridashi-web.studio.read-prefs
 * @stability experimental
 */
export const ReadPrefs = Mount.make("ReadPrefs", {}, (_root: HTMLElement) => storedPrefs);

/**
 * @hime5 kiridashi-web.studio.write-prefs
 * @stability experimental
 */
export const WritePrefs = Command.make("WritePrefs", { args: Prefs.fields }, (prefs) =>
  pipe(
    Schema.encodeEffect(PrefsJson)(prefs),
    Effect.flatMap((text) =>
      Effect.try({
        try: () => {
          globalThis.localStorage.setItem(PREFS_KEY, text);
        },
        catch: (cause) => StorageRefused.make({ cause }),
      }),
    ),
    Effect.ignore({ log: "Warn" }),
  ),
);

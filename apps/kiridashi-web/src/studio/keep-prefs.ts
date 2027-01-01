import { Effect, Option, Schema, pipe } from "effect";
import { Command, Mount } from "effect/ui";

import { StorageRefused } from "./storage-refused.ts";
import { FRESH, Prefs } from "./studio-model.ts";

/** @hime5 kiridashi-web.studio.prefs-key */
const PREFS_KEY = "kiridashi.prefs";

/** @hime5 kiridashi-web.studio.prefs-json */
const PrefsJson = Schema.fromJsonString(Prefs);

/** @hime5 kiridashi-web.studio.stored-prefs */
const storedPrefs = pipe(
  Effect.try({
    try: () => globalThis.localStorage.getItem(PREFS_KEY),
    catch: (cause) => StorageRefused.make({ cause }),
  }),
  Effect.flatMap(Schema.decodeUnknownEffect(PrefsJson)),
  Effect.option,
  Effect.map(Option.getOrElse(() => ({ isAdvancing: FRESH.isAdvancing, pins: FRESH.pins }))),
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
    Effect.ignore,
  ),
);

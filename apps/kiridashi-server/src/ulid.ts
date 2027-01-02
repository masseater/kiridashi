import { ONE } from "@kiridashi/studio-schema";
import { Array as Arr, Clock, Effect, String as Str, pipe } from "effect";
import { SecureRandom } from "effect/crypto";

/** @hime5 kiridashi.server.ulid-alphabet */
const ALPHABET = pipe("0123456789ABCDEFGHJKMNPQRSTVWXYZ", Str.split(""));

/** @hime5 kiridashi.server.ulid-time-length */
const TIME_LENGTH = 10;

/** @hime5 kiridashi.server.ulid-random-length */
const RANDOM_LENGTH = 16;

const letterOf = (value: number): string => ALPHABET[value % ALPHABET.length] ?? "";

const timeLetters = (now: number): string =>
  pipe(
    Arr.makeBy(TIME_LENGTH, (index) =>
      letterOf(Math.floor(now / ALPHABET.length ** (TIME_LENGTH - index - ONE))),
    ),
    Arr.join(""),
  );

/**
 * @stability unstable
 * @hime5 kiridashi-server.ulid.new-ulid
 */
export const newUlid = Effect.gen(function* newUlid() {
  const random = yield* SecureRandom.SecureRandom;
  const now = yield* Clock.currentTimeMillis;
  const bytes = yield* pipe(random.randomBytes(RANDOM_LENGTH), Effect.orDie);
  return pipe(Array.from(bytes, letterOf), Arr.join(""), (tail) => `${timeLetters(now)}${tail}`);
});

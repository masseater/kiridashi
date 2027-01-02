import { TokenVault } from "@kiridashi/executor";
import { ZERO } from "@kiridashi/studio-schema";
import { Effect, FileSystem, Layer, Option, Path, Redacted, Schema, pipe } from "effect";
import { Aead, SecureRandom } from "effect/crypto";

import { BlobStore } from "#/storage/index.ts";

type Tokens = Parameters<TokenVault["Service"]["save"]>[0];

/** @hime5 kiridashi.colab.stored-tokens */
const StoredTokens = Schema.fromJsonString(
  Schema.Struct({
    accessToken: Schema.NonEmptyString,
    refreshToken: Schema.NonEmptyString,
    expiresAt: Schema.Int,
  }),
);

/** @hime5 kiridashi.colab.owner-only */
const OWNER_ONLY = { mode: 0o600 } as const;

const readOrCreateKey = Effect.fn(function* readOrCreateKey(keyPath: string) {
  const fs = yield* FileSystem.FileSystem;
  const random = yield* SecureRandom.SecureRandom;
  const exists = yield* fs.exists(keyPath);
  if (!exists) {
    const fresh = yield* random.randomBytes(Aead.aes256Gcm.keyLength);
    yield* fs.writeFile(keyPath, fresh, OWNER_ONLY);
  }
  const bytes = yield* fs.readFile(keyPath);
  return yield* Aead.key(Aead.aes256Gcm, bytes);
});

const seal = Effect.fn(function* seal(key: Aead.Key, tokens: Tokens) {
  const aead = yield* Aead.Aead;
  const random = yield* SecureRandom.SecureRandom;
  const nonce = yield* random.randomBytes(Aead.aes256Gcm.nonceLength);
  const json = yield* pipe(
    {
      accessToken: Redacted.value(tokens.accessToken),
      refreshToken: Redacted.value(tokens.refreshToken),
      expiresAt: tokens.expiresAt,
    },
    Schema.encodeEffect(StoredTokens),
  );
  const sealed = yield* aead.encrypt(key, new TextEncoder().encode(json), { nonce });
  return Uint8Array.from([...nonce, ...sealed]);
});

const open = Effect.fn(function* open(key: Aead.Key, bytes: Uint8Array) {
  const aead = yield* Aead.Aead;
  const { nonceLength } = Aead.aes256Gcm;
  const nonce = bytes.slice(ZERO, nonceLength);
  const plain = yield* aead.decrypt(key, bytes.slice(nonceLength), { nonce });
  const stored = yield* pipe(new TextDecoder().decode(plain), Schema.decodeEffect(StoredTokens));
  return {
    accessToken: Redacted.make(stored.accessToken),
    refreshToken: Redacted.make(stored.refreshToken),
    expiresAt: stored.expiresAt,
  } satisfies Tokens;
});

/**
 * @hime5 kiridashi.colab.token-vault-layer
 * @stability unstable
 */
export const TokenVaultLive = Layer.effect(
  TokenVault,
  Effect.gen(function* TokenVaultLive() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { root } = yield* BlobStore;
    const context = yield* Effect.context<Aead.Aead | SecureRandom.SecureRandom>();
    const key = yield* readOrCreateKey(path.join(root, "colab.key"));
    const tokenPath = path.join(root, "colab.tokens");
    return {
      load: pipe(
        fs.readFile(tokenPath),
        Effect.flatMap((bytes) => open(key, bytes)),
        Effect.asSome,
        Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
        Effect.tapError((refusal) => Effect.logWarning("保存した Colab の認証を読めない", refusal)),
        Effect.orElseSucceed(() => Option.none()),
        Effect.provide(context),
      ),
      save: (tokens: Tokens): Effect.Effect<void> =>
        pipe(
          seal(key, tokens),
          Effect.flatMap((bytes) => fs.writeFile(tokenPath, bytes, OWNER_ONLY)),
          Effect.orDie,
          Effect.provide(context),
        ),
    };
  }),
);

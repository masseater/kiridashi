import { localDirectory } from "@r_masseater/node-repo/local-state";
import { run } from "@r_masseater/node-repo/process";
import { Console, Effect, FileSystem, Path, Schema, pipe } from "effect";
import { Digest } from "effect/crypto";
import { HttpClient, HttpClientResponse } from "effect/http";

/** @hime5 kiridashi-studio.agent-sdk.registry */
const REGISTRY = "https://registry.npmjs.org/@anthropic-ai";

/** @hime5 kiridashi-studio.agent-sdk.archive */
const ARCHIVE = "package.tgz";

/** @hime5 kiridashi-studio.agent-sdk.packages */
const PACKAGES = ["claude-agent-sdk", `claude-agent-sdk-${process.platform}-${process.arch}`];

/** @hime5 kiridashi-studio.agent-sdk.wanted-version */
const Wanted = Schema.fromJsonString(Schema.Struct({ version: Schema.String }));

/** @hime5 kiridashi-studio.agent-sdk.published-package */
const Published = Schema.Struct({
  dist: Schema.Struct({ tarball: Schema.String, integrity: Schema.String }),
});

/** @hime5 kiridashi-studio.agent-sdk.tagged-error */
const taggedError = Schema.TaggedError;

export class BrokenDownload extends taggedError<
  BrokenDownload,
  { readonly brand: unique symbol }
>()("BrokenDownload", { message: Schema.String }) {}

const publishedAt = Effect.fn(function* publishedAt(address: string) {
  const { dist } = yield* pipe(
    HttpClient.get(address),
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap(HttpClientResponse.schemaBodyJson(Published)),
  );
  return dist;
});

const integrityOf = Effect.fn(function* integrityOf(bytes: Uint8Array) {
  const digest = yield* Digest.Digest;
  const hash = yield* digest.digest(Digest.sha512, bytes);
  const text = yield* Schema.encodeEffect(Schema.Uint8ArrayFromBase64)(hash);
  return `sha512-${text}`;
});

const fetchArchive = Effect.fn(function* fetchArchive(address: string, file: string) {
  const fs = yield* FileSystem.FileSystem;
  const { tarball, integrity } = yield* publishedAt(address);
  yield* run("curl", ["-fsSL", "--retry", "5", "-o", file, tarball]);
  const bytes = yield* fs.readFile(file);
  const found = yield* integrityOf(bytes);
  if (found !== integrity) {
    return yield* BrokenDownload.make({ message: `${tarball} が壊れている` });
  }
  return bytes.length;
});

const download = Effect.fn(function* download(address: string, into: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* Console.log(`Claude Agent SDK を取得する: ${address}`);
  yield* fetchArchive(address, path.join(into, ARCHIVE));
  yield* run("tar", ["-xzf", ARCHIVE, "--strip-components=1"], { cwd: into });
  return yield* fs.remove(path.join(into, ARCHIVE));
});

/** @stability unstable */
export const fetchAgentSdk = Effect.fn(function* fetchAgentSdk(app: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { version } = yield* pipe(
    fs.readFileString(path.join(app, "agent-sdk.json")),
    Effect.flatMap(Schema.decodeEffect(Wanted)),
  );
  yield* Effect.forEach(
    PACKAGES,
    (name) =>
      localDirectory({
        in: path.join(app, "node_modules", "@anthropic-ai"),
        name,
        fill: (into) => download(`${REGISTRY}/${name}/${version}`, into),
      }),
    { concurrency: "unbounded", discard: true },
  );
});

import { Effect, FileSystem, Path, Schema, pipe } from "effect";

import { releasePlaces } from "./release-places.ts";

/** @hime5 kiridashi-studio.release.agent-sdk-manifest */
const SdkManifest = Schema.fromJsonString(Schema.Struct({ version: Schema.String }));

/** @hime5 kiridashi-studio.release.agent-sdk-directory */
const SDK = "libs/kiridashi-resolver/node_modules/@anthropic-ai/claude-agent-sdk";

const copyAgentSdkVersion = Effect.fn(function* copyAgentSdkVersion(from: string, to: string) {
  const fs = yield* FileSystem.FileSystem;
  const version = yield* pipe(
    fs.readFileString(from),
    Effect.flatMap(Schema.decodeEffect(SdkManifest)),
    Effect.flatMap(Schema.encodeEffect(SdkManifest)),
  );
  yield* fs.writeFileString(to, version);
});

/** @stability unstable */
export const copyApp = Effect.fn(function* copyApp(into: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { app, repository } = yield* releasePlaces("windows-x86_64");
  const launcher = "kiridashi.cmd";
  yield* fs.copy(path.join(app, "dist"), path.join(into, "app"));
  yield* copyAgentSdkVersion(
    path.join(repository, SDK, "package.json"),
    path.join(into, "app", "agent-sdk.json"),
  );
  yield* fs.copy(path.join(repository, "apps/kiridashi-web/dist/client"), path.join(into, "web"));
  yield* fs.copyFile(path.join(app, "release", launcher), path.join(into, launcher));
  yield* fs.copyFile(process.execPath, path.join(into, "node.exe"));
});

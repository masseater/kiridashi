import { Effect, Path } from "effect";

/** @stability unstable */
export const releasePlaces = Effect.fn(function* releasePlaces(platform: string) {
  const path = yield* Path.Path;
  const app = path.resolve(import.meta.dirname, "../..");
  const repository = path.resolve(app, "../..");
  const cache = path.join(repository, ".cache", "release");
  return {
    app,
    repository,
    cache,
    toolkitName: `toolkit-cuda-12.9.1-llama-b13863-${platform}`,
    toolkit: path.join(cache, `toolkit-cuda-12.9.1-llama-b13863-${platform}`),
    runtime: path.join(cache, "runtime"),
    built: path.join(repository, ".cache", "target", "release"),
  };
});

import { Studio, StudioPlaces, studioAddress } from "@kiridashi/server";
import { Console, Effect, Layer, pipe } from "effect";

import manifest from "#package.json" with { type: "json" };

type GivenPlaces = Omit<StudioPlaces["Service"], "releaseTag">;

/** @stability unstable */
export const serve = Effect.fn(function* serve<Failure, Requirements>(
  given: GivenPlaces,
  whenReady: Effect.Effect<unknown, Failure, Requirements>,
) {
  const places = Layer.succeed(StudioPlaces, {
    ...given,
    releaseTag: `kiridashi-studio-v${manifest.version}`,
  });
  yield* Console.log(studioAddress(given.port));
  return yield* pipe(
    Layer.effectDiscard(whenReady),
    Layer.provide(Studio),
    Layer.provide(places),
    Layer.launch,
  );
});

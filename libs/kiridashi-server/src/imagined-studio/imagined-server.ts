import { ColabOAuthClient } from "@kiridashi/executor";
import { Layer, Option, Redacted, pipe } from "effect";
import { HttpPlatform } from "effect/http";

import { TokenVaultLive } from "#/colab/index.ts";
import { StudioOrigin } from "#/http/index.ts";
import { CryptoLive } from "#/stage-services.ts";

import { ImaginedPipeline } from "./imagined-pipeline.ts";
import { ImaginedPlaces } from "./imagined-places.ts";
import { StepGate } from "./step-gate.ts";

/** @hime5 kiridashi.testing.origin */
export const ORIGIN = "http://127.0.0.1:4319";

/** @hime5 kiridashi.testing.open-gate */
const OpenGate = Layer.succeed(StepGate, { around: (work) => work });

/** @hime5 kiridashi.testing.open-pipeline */
const OpenPipeline = pipe(ImaginedPipeline, Layer.provide(OpenGate));

/** @hime5 kiridashi.testing.oauth-client */
const OAuthClientLive = Layer.succeed(
  ColabOAuthClient,
  Option.some({ clientId: "imagined", clientSecret: Redacted.make("obviously-fake") }),
);

/**
 * @hime5 kiridashi.testing.imagined-services
 * @stability unstable
 */
export const ImaginedServices = pipe(
  Layer.mergeAll(
    OpenPipeline,
    TokenVaultLive,
    OAuthClientLive,
    ImaginedPlaces,
    HttpPlatform.layer,
    Layer.succeed(StudioOrigin, ORIGIN),
  ),
  Layer.provideMerge(CryptoLive),
);

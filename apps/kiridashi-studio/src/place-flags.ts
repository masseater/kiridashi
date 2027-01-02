import { pipe } from "effect";
import { Flag } from "effect/cli";

/** @hime5 kiridashi-studio.default-port */
const DEFAULT_PORT = 4319;

/**
 * @hime5 kiridashi-studio.place-flags
 * @stability unstable
 */
export const placeFlags = {
  dataDir: pipe(
    Flag.Directory("data-dir"),
    Flag.withDescription("Folder that keeps the ledger and the clips."),
    Flag.optional,
  ),
  port: pipe(
    Flag.Int("port"),
    Flag.withDescription("Port that the studio listens on."),
    Flag.withDefault(DEFAULT_PORT),
  ),
};

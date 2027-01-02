import { Effect } from "effect";
import { serve } from "srvx";

/** @hime5 kiridashi.http.loopback */
const LOOPBACK = "127.0.0.1";

export const studioAddress = (port: number): string => `http://${LOOPBACK}:${String(port)}`;

/** @stability unstable */
export const listen = Effect.fn(function* listen(
  port: number,
  handler: (request: Request) => Promise<Response>,
) {
  const server = serve({
    fetch: handler,
    hostname: LOOPBACK,
    port,
    silent: true,
    gracefulShutdown: false,
  });
  yield* Effect.acquireRelease(
    Effect.promise(() => server.ready()),
    () => Effect.promise(() => server.close(true)),
  );
});

import { run } from "@r_masseater/node-repo/process";
import { Config, Effect } from "effect";

/** @stability unstable */
export const openBrowser = Effect.fn(function* openBrowser(address: string) {
  const system = yield* Config.String("OS").pipe(Config.withDefault(""));
  if (system === "Windows_NT") {
    return yield* run("rundll32", ["url.dll,FileProtocolHandler", address]);
  }
  return yield* run("xdg-open", [address]);
});

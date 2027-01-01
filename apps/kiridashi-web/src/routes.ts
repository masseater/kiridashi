import { Route } from "effect/ui";

/**
 * @hime5 kiridashi-web.routes.studio-route
 * @stability experimental
 */
export const StudioRoute = Route.union({
  Home: Route.make("/"),
  NotFound: Route.make("/*"),
});

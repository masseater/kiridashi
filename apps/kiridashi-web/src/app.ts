import { page, pages, verbatim } from "@r_masseater/plover";
import { Main, NotFoundHeading } from "@r_masseater/plover/ui";

import { messages } from "#/messages.ts";
import { StudioPage } from "#/page/index.ts";
import { StudioRoute } from "#/routes.ts";

/**
 * @hime5 kiridashi-web.app.app
 * @stability experimental
 */
export const app = pages(StudioRoute, {
  pages: {
    Home: page(StudioPage, {
      head: () => ({ title: verbatim("kiridashi"), description: messages.text("description") }),
      prefetch: false,
    }),
  },
  notFound: {
    head: () => ({
      title: messages.text("notFound"),
      description: messages.text("notFoundDescription"),
    }),
    view: (html) => Main(html).children(NotFoundHeading(html)),
  },
  i18n: messages,
  prerender: ["/"],
  published: true,
});

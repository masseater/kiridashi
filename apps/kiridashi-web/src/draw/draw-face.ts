import { ONE } from "@kiridashi/studio-schema";
import { verbatim } from "@r_masseater/plover";
import { Avatar } from "@r_masseater/plover/ui";
import { Option, String as Str, pipe } from "effect";

import type { CastMember } from "#/lines/index.ts";

import type { Drawn, Kit } from "./seen.ts";

/** @stability experimental */
export const face = (html: Kit, { character }: CastMember): Drawn => {
  const src = pipe(
    Option.fromNullOr(character.avatarBlobId),
    Option.map((blobId) => ({ src: `/api/avatars/${blobId}` })),
    Option.getOrElse(() => ({})),
  );
  return Avatar(html, {
    key: character.characterId,
    props: src,
    view: ({ root, image, fallback }) => {
      const picture = image(html.img.attr("alt", ""));
      const initial = pipe(character.name, Str.takeLeft(ONE), verbatim);
      const letter = fallback(html.span.children(initial));
      const frame = root(html.span.attrs({ "aria-hidden": "true", translate: "no" }));
      return frame.children(picture, letter);
    },
  });
};

import { ColabGpuTier, GpuStageName } from "@kiridashi/studio-schema";
import { verbatim } from "@r_masseater/plover";
import {
  ButtonLink,
  Cluster,
  NativeSelect,
  SelectOption,
  SidebarGroup,
  SidebarGroupLabel,
  Stack,
  Text,
  Toggle,
} from "@r_masseater/plover/ui";
import { Array as Arr, Option, Schema, pipe } from "effect";

import type { Overview } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage, stageName } from "#/studio/index.ts";

import { ChooseOne } from "./choose-one.ts";
import type { Drawn, Kit, Seen } from "./seen.ts";

/** @hime5 kiridashi-web.draw.read-tier */
const readTier = Schema.decodeUnknownOption(ColabGpuTier);

const place = (html: Kit, { settings }: Overview, stage: typeof GpuStageName.Type): Drawn => {
  const chosen = settings.routing[stage];
  const control = ChooseOne(html, {
    name: stage,
    label: stageName(stage),
    value: chosen,
    choices: [
      {
        value: "local",
        label: messages.text("localGpu"),
        message: StudioMessage.ChangedPlace({ stage, place: "local" }),
      },
      {
        value: "colab",
        label: messages.text("colab"),
        message: StudioMessage.ChangedPlace({ stage, place: "colab" }),
      },
    ],
  });
  return Cluster(html.div.key(stage), { justify: "between", nowrap: true }).children(
    Text(html.span, { size: "xs", quiet: true }).children(stageName(stage)),
    control,
  );
};

const account = (html: Kit, { colab }: Overview): Drawn => {
  if (colab === "CONNECTED") {
    return Text(html.p, { size: "sm", tone: "success" }).children(messages.text("colabConnected"));
  }
  if (colab === "SIGNED_OUT") {
    return ButtonLink(html, {
      href: "/api/colab/sign-in",
      external: true,
      variant: "outline",
      size: "sm",
    })
      .attr("target", "_self")
      .children(messages.text("signInColab"));
  }
  return Text(html.p, { size: "xs", tone: "warning" }).children(
    messages.text("colabNotConfigured"),
  );
};

const gpu = (html: Kit, { settings }: Overview): Drawn =>
  NativeSelect(html, { label: messages.text("colabGpu") })
    .value(settings.colabGpuPreference)
    .on("change", ({ value }) =>
      pipe(
        readTier(value),
        Option.map((tier) => StudioMessage.ChangedGpu({ tier })),
        Option.getOrUndefined,
      ),
    )
    .children(
      ...pipe(
        ColabGpuTier.literals,
        Arr.map((tier) => SelectOption(html, { value: tier }).children(verbatim(tier))),
      ),
    );

const fallback = (html: Kit, { settings }: Overview): Drawn =>
  Toggle(html, {
    props: { pressed: settings.autoFallbackToLocal },
    onToggle: () => StudioMessage.ToggledFallback(),
  }).children(messages.text("fallBackToLocal"));

const controls = (html: Kit, overview: Overview): Drawn => {
  const places = pipe(
    GpuStageName.literals,
    Arr.map((stage) => place(html, overview, stage)),
  );
  const colab = Cluster(html.div, { gap: "sm", justify: "between" });
  return Stack(html.div, { gap: "sm", padding: "xs" }).children(
    ...places,
    colab.children(account(html, overview), gpu(html, overview)),
    fallback(html, overview),
  );
};

/** @stability experimental */
export const Places = ({ html, studio }: Seen): readonly Drawn[] =>
  pipe(
    studio.overview,
    Option.map((overview) =>
      SidebarGroup(html.section).children(
        SidebarGroupLabel(html.div).children(messages.text("placeOfWork")),
        controls(html, overview),
      ),
    ),
    Option.toArray,
  );

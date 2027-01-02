import { BACKEND, ONE } from "@kiridashi/studio-schema";
import type { ExecutedBackend } from "@kiridashi/studio-schema";
import { verbatim } from "@r_masseater/plover";
import {
  Button,
  Cluster,
  Progress,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarItem,
  SidebarLabel,
  Stack,
  Text,
} from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";

import type { Overview } from "#/lines/index.ts";
import { messages } from "#/messages.ts";
import { StudioMessage, chunksDone, pipelineStageName, videoIdOf } from "#/studio/index.ts";
import type { Text as Words } from "#/studio/index.ts";

import type { Drawn, Kit, Seen } from "./seen.ts";

type Movie = Overview["videos"][number];

type Stage = Movie["stages"][number];

const currentOf = (isChosen: boolean): "false" | "page" => {
  if (isChosen) {
    return "page";
  }
  return "false";
};

const placeName = (place: typeof ExecutedBackend.Type, gpu: string): Words => {
  if (place === BACKEND.colab) {
    return messages.text("placeColab", { gpu });
  }
  if (place === BACKEND.local) {
    return messages.text("placeLocal");
  }
  return messages.text("placeClaude");
};

const stageTitle = ({ stage, activeBackend }: Stage, gpu: string): Words =>
  pipe(
    Option.fromNullOr(activeBackend),
    Option.match({
      onNone: () => pipelineStageName(stage),
      onSome: (place) =>
        messages.text("stageOn", { stage: pipelineStageName(stage), place: placeName(place, gpu) }),
    }),
  );

const stageBar = (html: Kit, stage: Stage, gpu: string): Drawn => {
  const done = chunksDone(stage.stage, stage.completedChunks, stage.totalChunks);
  return Progress(html, {
    key: stage.stage,
    props: {
      value: stage.completedChunks,
      max: Math.max(stage.totalChunks, ONE),
      valueText: done,
    },
    view: ({ root, label, value, track, indicator }) => {
      const title = Text(label(html.span), { size: "xs" }).children(stageTitle(stage, gpu));
      const count = Text(value(html.span), { size: "xs", quiet: true, numeric: true });
      const filled = indicator(html.div);
      const bar = track(html.div).children(filled);
      const words = Cluster(html.div, { justify: "between", nowrap: true });
      const all = root(html.div).children(words.children(title, count.children(done)), bar);
      return all;
    },
  });
};

const jobButton = (html: Kit, { video }: Movie): Drawn => {
  const { videoId, stageStatus } = video;
  if (stageStatus === "FAILED") {
    return Button(html, {
      onPress: StudioMessage.ClickedResume({ videoId }),
      size: "sm",
      variant: "outline",
    }).children(messages.text("retryJob"));
  }
  if (stageStatus === "PAUSED") {
    return Button(html, {
      onPress: StudioMessage.ClickedResume({ videoId }),
      size: "sm",
      variant: "outline",
    }).children(messages.text("resumeJob"));
  }
  return Button(html, {
    onPress: StudioMessage.ClickedPause({ videoId }),
    size: "sm",
    variant: "outline",
  }).children(messages.text("pauseJob"));
};

const failure = (html: Kit, { video }: Movie): readonly Drawn[] =>
  pipe(
    Option.fromNullOr(video.lastError),
    Option.map((reason) =>
      Text(html.p, { size: "xs", tone: "destructive" })
        .attrs({ translate: "no", role: "alert" })
        .children(verbatim(reason)),
    ),
    Option.toArray,
  );

const jobOf = (html: Kit, movie: Movie, bars: readonly Drawn[]): readonly Drawn[] => {
  if (movie.video.stageStatus === "READY") {
    return [];
  }
  const actions = Cluster(html.div, { gap: "xs" }).children(jobButton(html, movie));
  return [
    Stack(html.div, { gap: "xs", padding: "xs" }).children(
      ...bars,
      ...failure(html, movie),
      actions,
    ),
  ];
};

const movieRow = (html: Kit, movie: Movie, bars: readonly Drawn[]): Drawn => {
  const { videoId, title } = movie.video;
  const isChosen = Arr.isReadonlyArrayNonEmpty(bars);
  const choose = SidebarItem(
    Button(html, { onPress: StudioMessage.ChoseVideo({ videoId }), variant: "ghost" }),
  ).attrs({ "aria-current": currentOf(isChosen), translate: "no" });
  const name = SidebarLabel(html.span).children(verbatim(title));
  return html.div.key(videoId).children(choose.children(name), ...jobOf(html, movie, bars));
};

/** @stability experimental */
export const Movies = ({ html, studio }: Seen): Drawn => {
  const chosen = videoIdOf(studio);
  const { videos, gpu } = pipe(
    studio.overview,
    Option.match({
      onNone: () => ({ videos: [], gpu: "" }),
      onSome: (overview) => ({
        videos: overview.videos,
        gpu: overview.settings.colabGpuPreference,
      }),
    }),
  );
  const barsOf = ({ video, stages }: Movie): readonly Drawn[] =>
    pipe(
      stages,
      Arr.filter(({ totalChunks }) => totalChunks >= ONE),
      Arr.filter(() => Option.contains<string>(video.videoId)(chosen)),
      Arr.map((stage) => stageBar(html, stage, gpu)),
    );
  const rows = pipe(
    videos,
    Arr.map((movie) => movieRow(html, movie, barsOf(movie))),
  );
  return SidebarGroup(html.section).children(
    SidebarGroupLabel(html.div).children(messages.text("movies")),
    ...rows,
  );
};

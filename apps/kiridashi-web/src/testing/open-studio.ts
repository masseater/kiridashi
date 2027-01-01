import { Array as Arr, Effect, Option, Predicate, Schedule, pipe } from "effect";
import { page, userEvent } from "vite-plus/test/browser";

/** @hime5 kiridashi-web.testing.look-again */
const LOOK_AGAIN = Schedule.spaced("5 millis");

/** @hime5 kiridashi-web.testing.patience */
const PATIENCE = "30 seconds";

/** @hime5 kiridashi-web.testing.first-patience */
const FIRST_PATIENCE = "100 seconds";

/** @hime5 kiridashi-web.testing.frame-size */
const FRAME_SIZE = { width: "1590", height: "990" } as const;

/** @hime5 kiridashi-web.testing.current-row */
const CURRENT_ROW = "li[aria-current=true]";

const made = (): HTMLIFrameElement => {
  const frame = document.createElement("iframe");
  frame.title = "studio";
  frame.width = FRAME_SIZE.width;
  frame.height = FRAME_SIZE.height;
  frame.src = "/?studio";
  document.body.append(frame);
  return frame;
};

const seenWithin = (
  check: () => boolean,
  patience: typeof FIRST_PATIENCE | typeof PATIENCE,
): Effect.Effect<void> =>
  pipe(
    Effect.sync(check),
    Effect.repeat({ schedule: LOOK_AGAIN, until: (isSeen) => isSeen }),
    Effect.timeout(patience),
    Effect.orDie,
    Effect.asVoid,
  );

/** @stability experimental */
export const until = (check: () => boolean): Effect.Effect<void> => seenWithin(check, PATIENCE);

const isRow = (element: Element): element is HTMLElement =>
  pipe(element, Predicate.hasProperty("dataset"));

const keyOf = ({ dataset }: HTMLElement): string => dataset["key"] ?? "";

const isMedia = (element: Element): element is HTMLMediaElement =>
  pipe(element, Predicate.hasProperty("muted"));

const hrefOf = (links: readonly Element[], name: string): string =>
  pipe(
    links,
    Arr.filter(({ textContent }) => textContent === name),
    Arr.map((link) => link.getAttribute("href") ?? ""),
    Arr.join(" "),
  );

/**
 * @hime5 kiridashi-web.testing.open-studio
 * @stability experimental
 */
export const openStudio = Effect.gen(function* openStudio() {
  const frame = yield* Effect.acquireRelease(Effect.sync(made), (opened) =>
    Effect.sync(() => {
      opened.remove();
    }),
  );
  const studio = page.frameLocator(page.getByTitle("studio"));
  const all = (selector: string): readonly Element[] =>
    pipe(
      Option.fromNullOr(frame.contentDocument),
      Option.map((screen) => Arr.fromIterable(screen.querySelectorAll(selector))),
      Option.getOrElse(() => []),
    );
  const textOf = (selector: string): string =>
    pipe(
      all(selector),
      Arr.map(({ textContent }) => textContent),
      Arr.join(" "),
    );
  const media = (selector: "audio" | "video"): HTMLMediaElement =>
    pipe(all(selector), Arr.filter(isMedia), Arr.head, Option.getOrThrow);
  const current = (): string =>
    pipe(all(CURRENT_ROW), Arr.filter(isRow), Arr.map(keyOf), Arr.join(" "));
  yield* seenWithin(() => current() !== "", FIRST_PATIENCE);
  frame.focus();
  return {
    textOf,
    media,
    current,
    press: (keys: string): Effect.Effect<void> => Effect.promise(() => userEvent.keyboard(keys)),
    click: (name: string): Effect.Effect<void> =>
      Effect.promise(() => studio.getByRole("button", { name, exact: true }).click()),
    choose: (group: string, name: string): Effect.Effect<void> =>
      Effect.promise(() =>
        studio.getByRole("radiogroup", { name: group }).getByRole("radio", { name }).click(),
      ),
    write: (name: string, text: string): Effect.Effect<void> =>
      Effect.promise(() => studio.getByRole("textbox", { name, exact: true }).fill(text)),
    linkOf: (name: string): string => hrefOf(all("a[download]"), name),
  };
});

export type StudioScreen = Readonly<Effect.Success<typeof openStudio>>;

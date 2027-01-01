import { SegmentedControl } from "@r_masseater/plover/ui";
import { Array as Arr, Option, pipe } from "effect";

import type { Message, Text } from "#/studio/index.ts";

import type { Drawn, Kit } from "./seen.ts";

type Choice<Value extends string> = Readonly<{ value: Value; label: Text; message: Message }>;

/** @stability experimental */
export const ChooseOne = <Value extends string>(
  html: Kit,
  {
    name,
    label,
    value,
    choices,
  }: Readonly<{
    name: string;
    label: Text;
    value: Value;
    choices: Arr.NonEmptyReadonlyArray<Choice<Value>>;
  }>,
): Drawn =>
  SegmentedControl(html, {
    key: name,
    props: {
      value,
      items: pipe(
        choices,
        Arr.map((choice) => ({ value: choice.value })),
      ),
    },
    onEmit: {
      Picked: (picked) =>
        pipe(
          choices,
          Arr.findFirst((choice) => choice.value === picked.value),
          Option.getOrElse(() => Arr.headNonEmpty(choices)),
          ({ message }) => message,
        ),
    },
    view: ({ root, segment, indicator }) => {
      const segments = pipe(
        choices,
        Arr.map((choice) =>
          segment({ element: html.button, value: choice.value }).children(choice.label),
        ),
      );
      const mark = indicator(html.span);
      const group = root(html.div.attr("aria-label", label)).children(mark, ...segments);
      return group;
    },
  });

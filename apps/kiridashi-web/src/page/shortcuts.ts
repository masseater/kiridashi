import { ONE } from "@kiridashi/studio-schema";
import { Array as Arr, pipe } from "effect";

import { PIN_COUNT } from "#/lines/index.ts";
import { StudioMessage } from "#/studio/index.ts";

/** @hime5 kiridashi-web.page.step-ms */
const STEP_MS = 50;

/** @hime5 kiridashi-web.page.digits */
const DIGITS = pipe(
  Arr.range(ONE, PIN_COUNT),
  Arr.map((digit) => ({ key: String(digit), message: StudioMessage.PressedDigit({ digit }) })),
);

/**
 * @hime5 kiridashi-web.page.shortcuts
 * @stability experimental
 */
export const SHORTCUTS = [
  ...DIGITS,
  { key: " ", message: StudioMessage.ToggledPlay() },
  { key: "j", message: StudioMessage.SteppedLine({ offset: 1 }), repeat: true },
  { key: "k", message: StudioMessage.SteppedLine({ offset: -1 }), repeat: true },
  { key: "v", message: StudioMessage.ToggledVoice() },
  { key: "e", message: StudioMessage.ClickedEdit() },
  { key: "d", message: StudioMessage.ToggledDiscard() },
  { key: "[", message: StudioMessage.AdjustedPadding({ side: "head", delta: -STEP_MS }) },
  { key: "]", message: StudioMessage.AdjustedPadding({ side: "head", delta: STEP_MS }) },
  { key: ";", message: StudioMessage.AdjustedPadding({ side: "tail", delta: -STEP_MS }) },
  { key: "'", message: StudioMessage.AdjustedPadding({ side: "tail", delta: STEP_MS }) },
] as const;

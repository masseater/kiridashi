import { TWO, ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, pipe } from "effect";

/** @hime5 kiridashi.pipeline.tile */
const TILE = { columns: 3, width: 320, height: 180, digit: 28, stroke: 6 } as const;

/** @hime5 kiridashi.pipeline.segment */
type Segment = "bottom" | "bottomLeft" | "bottomRight" | "middle" | "top" | "topLeft" | "topRight";

/** @hime5 kiridashi.pipeline.box */
type Box = readonly [left: number, top: number, width: number, height: number];

/** @hime5 kiridashi.pipeline.digit-segments */
const DIGIT_SEGMENTS: readonly (readonly Segment[])[] = [
  ["topRight", "bottomRight"],
  ["top", "topRight", "middle", "bottomLeft", "bottom"],
  ["top", "topRight", "middle", "bottomRight", "bottom"],
  ["topLeft", "middle", "topRight", "bottomRight"],
  ["top", "topLeft", "middle", "bottomRight", "bottom"],
  ["top", "topLeft", "middle", "bottomLeft", "bottomRight", "bottom"],
  ["top", "topRight", "bottomRight"],
  ["top", "topLeft", "topRight", "middle", "bottomLeft", "bottomRight", "bottom"],
  ["top", "topLeft", "topRight", "middle", "bottomRight", "bottom"],
];

/** @hime5 kiridashi.pipeline.reference-slots */
export const REFERENCE_SLOTS = DIGIT_SEGMENTS.length;

/** @hime5 kiridashi.pipeline.segment-boxes */
const SEGMENT_BOXES: Readonly<Record<Segment, Box>> = {
  top: [ZERO, ZERO, TILE.digit, TILE.stroke],
  topRight: [TILE.digit - TILE.stroke, ZERO, TILE.stroke, TILE.digit],
  bottomRight: [TILE.digit - TILE.stroke, TILE.digit, TILE.stroke, TILE.digit],
  bottom: [ZERO, TILE.digit * TWO - TILE.stroke, TILE.digit, TILE.stroke],
  bottomLeft: [ZERO, TILE.digit, TILE.stroke, TILE.digit],
  topLeft: [ZERO, ZERO, TILE.stroke, TILE.digit],
  middle: [ZERO, TILE.digit - TILE.stroke / TWO, TILE.digit, TILE.stroke],
};

const drawBox = ([left, top, width, height]: Box, color: string): string =>
  pipe(
    [`x=${String(left)}`, `y=${String(top)}`, `w=${String(width)}`, `h=${String(height)}`],
    Arr.join(":"),
    (place) => `drawbox=${place}:color=${color}:t=fill`,
  );

const drawSegment = (segment: Segment): string => {
  const [left, top, width, height] = SEGMENT_BOXES[segment];
  return drawBox([left + TILE.stroke, top + TILE.stroke, width, height], "yellow");
};

const drawSlot = (index: number): string => {
  const margin = TILE.stroke * TWO;
  const plate = drawBox([ZERO, ZERO, TILE.digit + margin, TILE.digit * TWO + margin], "black");
  const digit = pipe(DIGIT_SEGMENTS[index] ?? [], Arr.map(drawSegment));
  const scale = `[${String(index)}:v]scale=${String(TILE.width)}:${String(TILE.height)}`;
  return pipe(
    [scale, plate, ...digit],
    Arr.join(","),
    (filter) => `${filter}[slot${String(index)}]`,
  );
};

const placeOf = (index: number): string => {
  const left = (index % TILE.columns) * TILE.width;
  const top = Math.floor(index / TILE.columns) * TILE.height;
  return `${String(left)}_${String(top)}`;
};

const joinSlots = (slots: readonly number[]): string => {
  const names = pipe(
    slots,
    Arr.map((index) => `[slot${String(index)}]`),
    Arr.join(""),
  );
  if (Arr.length(slots) < TWO) {
    return `${names}null`;
  }
  const layout = pipe(slots, Arr.map(placeOf), Arr.join("|"));
  return `${names}xstack=inputs=${String(Arr.length(slots))}:layout=${layout}:fill=black`;
};

export const tileFilter = (count: number): string => {
  const slots = Arr.makeBy(count, (index) => index);
  return pipe([...pipe(slots, Arr.map(drawSlot)), joinSlots(slots)], Arr.join(";"));
};

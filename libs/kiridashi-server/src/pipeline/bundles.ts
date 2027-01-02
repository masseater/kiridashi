import { ZERO } from "@kiridashi/studio-schema";
import { Array as Arr, Option, Order, pipe } from "effect";

/** @hime5 kiridashi.pipeline.timed */
type Timed = Readonly<{ startMs: number; endMs: number }>;

export const bundled = <Item>(
  items: readonly Item[],
  fits: (bundle: readonly Item[], next: Item) => boolean,
): readonly (readonly Item[])[] =>
  Arr.unfold(items, (rest) => {
    const overflows = (item: Item, index: number): boolean =>
      index > ZERO && !fits(pipe(rest, Arr.take(index)), item);
    const size = pipe(
      rest,
      Arr.findFirstIndex(overflows),
      Option.getOrElse(() => Arr.length(rest)),
    );
    const parts = pipe(rest, Arr.splitAt(size));
    return pipe(
      parts,
      Option.liftPredicate(([bundle]) => Arr.isArrayNonEmpty(bundle)),
    );
  });

const extreme = (values: readonly number[], order: Order.Order<number>): number =>
  pipe(
    values,
    Arr.sortBy(order),
    Arr.head,
    Option.getOrElse(() => ZERO),
  );

export const spanOf = (items: readonly Timed[]): Timed => {
  const starts = pipe(
    items,
    Arr.map(({ startMs }) => startMs),
  );
  const ends = pipe(
    items,
    Arr.map(({ endMs }) => endMs),
  );
  return {
    startMs: extreme(starts, Order.Number),
    endMs: extreme(ends, Order.flip(Order.Number)),
  };
};

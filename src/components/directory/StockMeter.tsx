import clsx from "clsx";

/** Below this, a listing is close enough to selling out that it needs attention. */
export const LOW_STOCK_THRESHOLD = 10;

/**
 * Stock on hand: the number, plus a word only when it needs acting on.
 */
export function StockMeter({ stock }: { stock: number }) {
  const isOut = stock <= 0;
  const isLow = !isOut && stock < LOW_STOCK_THRESHOLD;

  return (
    <div className="flex flex-col items-end text-right">
      <span className="tabular-nums text-ink">{stock.toLocaleString()}</span>
      {isOut ? (
        <span className="text-[12.5px] text-danger-text">Out of stock</span>
      ) : isLow ? (
        <span className="text-[12.5px] text-warning-text">Low</span>
      ) : null}
    </div>
  );
}

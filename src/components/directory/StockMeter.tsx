import clsx from "clsx";

/** At or below this a listing is running low: the API's own rule, so labels match its counts. */
export const LOW_STOCK_THRESHOLD = 2;

/**
 * Stock on hand: the number, plus a word only when it needs acting on.
 */
export function StockMeter({ stock }: { stock: number }) {
  const isOut = stock <= 0;
  const isLow = !isOut && stock <= LOW_STOCK_THRESHOLD;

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

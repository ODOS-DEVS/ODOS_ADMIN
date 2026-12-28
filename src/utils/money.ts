/**
 * Money for tables and ledgers: GH₵1,284.50 — always two decimals so a column
 * of amounts lines up and reconciles. Display only.
 */
export function formatMoney(value: number, currency = "GHS") {
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCurrency(value: number, currency = "GHS") {
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Money shown to the exact pesewa.
 *
 * `formatCurrency` rounds to whole cedis, which is right for dashboard figures
 * and wrong anywhere the precise amount is the point. A payout warning reading
 * "GH₵740 more than they earned" when the shortfall is GH₵739.53 invites the
 * admin to reconcile against a number that does not exist.
 *
 * Use this for amounts someone will act on or check against a ledger.
 */
export function formatCurrencyExact(value: number, currency = "GHS") {
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

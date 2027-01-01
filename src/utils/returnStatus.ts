import { labelForStatus } from "@/components/directory/statusTone";
import type { AdminReturnRequest } from "@/types";
import { formatCurrencyExact } from "@/utils/format";

type ReturnStatus = AdminReturnRequest["status"];

const RETURN_STATUSES = [
  "requested",
  "under_review",
  "approved",
  "awaiting_return",
  "received",
  "rejected",
  "refunded",
  "exchanged",
] as const;

/** The steps the server accepts from each status (ALLOWED_RETURN_STATUS_TRANSITIONS in the API). */
const NEXT_STEPS: Record<string, readonly string[]> = {
  requested: ["under_review", "approved", "awaiting_return", "rejected", "refunded", "exchanged"],
  under_review: ["approved", "awaiting_return", "rejected", "refunded", "exchanged"],
  approved: ["awaiting_return", "received", "rejected", "refunded", "exchanged"],
  awaiting_return: ["received", "rejected", "refunded", "exchanged"],
  received: ["refunded", "exchanged", "rejected"],
  rejected: [],
  refunded: [],
  exchanged: [],
};

export const OPEN_RETURN_STATUSES: readonly string[] = RETURN_STATUSES.filter(
  (status) => NEXT_STEPS[status].length > 0,
);

export const RETURN_STATUS_VALUES: readonly string[] = RETURN_STATUSES;

const toOption = (status: string) => ({ label: labelForStatus(status), value: status });

export const RETURN_STATUS_OPTIONS = RETURN_STATUSES.map(toOption);

/** The current status (to save a note only), then each step the server allows. */
export function returnStatusOptionsFor(current: ReturnStatus) {
  return [current, ...(NEXT_STEPS[current] ?? [])].map(toOption);
}

/** Rejected, refunded and exchanged returns can't be changed again. */
export function isReturnClosed(status: ReturnStatus) {
  return NEXT_STEPS[status]?.length === 0;
}

/**
 * Settling before the item is marked received is refused unless the return is
 * waived on purpose, so the "Shop doesn't want it back" tick is needed.
 */
export function needsReturnWaiver(current: ReturnStatus, next: ReturnStatus) {
  return current !== "received" && (next === "refunded" || next === "exchanged");
}

/** Says what saving will really do. Only a refund moves money. */
export function returnConfirmText(
  request: Pick<AdminReturnRequest, "orderNumber" | "status" | "refundAmount">,
  next: ReturnStatus,
  draftRefund: string,
) {
  if (next === request.status) {
    return `Save your changes to ${request.orderNumber}. Its status stays "${labelForStatus(next)}".`;
  }
  const change = `Mark ${request.orderNumber} as "${labelForStatus(next)}".`;
  if (next === "refunded") {
    const amount = draftRefund.trim() ? Number(draftRefund) : request.refundAmount;
    const money = amount != null ? formatCurrencyExact(amount) : "The refund";
    return `${change} ${money} goes to the customer's ODOS wallet straight away. This can't be undone.`;
  }
  if (isReturnClosed(next)) return `${change} This closes the return and can't be undone.`;
  return change;
}

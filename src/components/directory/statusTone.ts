import type { StateTone } from "@/components/directory/StatePill";

/**
 * Maps a backend status string to a pill tone.
 *
 * Kept alongside StatePill rather than inside it so the component stays a dumb
 * presenter — the meaning of "suspended" belongs to the domain, not to a pill.
 */
const TONES: Record<string, StateTone> = {
  // order lifecycle
  pending_payment: "warning",
  pending: "warning",
  confirmed: "info",
  processing: "info",
  ready: "info",
  out_for_delivery: "info",
  delivered: "success",
  cancelled: "danger",
  // payment
  paid: "success",
  failed: "danger",
  refunded: "neutral", // money went back: closed, not failed
  partially_refunded: "neutral", // money already went back (part of it): closed like "refunded", not waiting
  non_refundable: "neutral", // D25: cancelled booking whose terms kept the whole payment; closed, nothing owed
  // refund lifecycle. "successful" is the only one that means the money is
  // actually back; "approved" is still in progress, so it is blue, not green.
  approved: "info",
  successful: "success",
  not_applicable: "neutral",
  // cancellation
  requested: "warning",
  // returns
  awaiting_return: "warning",
  received: "info",
  completed: "danger",
  rejected: "neutral",
  expired: "neutral",
  payment_failed: "danger",
  // product
  active: "success",
  hidden: "neutral",
  suspended: "danger",
  draft: "neutral",
};

const LABELS: Record<string, string> = {
  out_for_delivery: "Out for delivery",
  awaiting_return: "Waiting for the item",
  received: "Item received",
  pending_payment: "Awaiting payment",
  partially_refunded: "Part refunded",
  non_refundable: "Non-refundable (terms)",
  not_applicable: "No refund due",
  successful: "Paid back",
  payment_failed: "Payment failed",
};

export function toneForStatus(status: string): StateTone {
  return TONES[status] ?? "neutral";
}

export function labelForStatus(status: string): string {
  if (LABELS[status]) return LABELS[status];
  return status.replace(/_/g, " ").replace(/^\w/, (character) => character.toUpperCase());
}

/**
 * A store's status, saying why it is suspended (backlog 79a0c65): an admin
 * suspended the store itself, or it went down with its vendor's account.
 */
export function labelForStoreStatus(status: string, suspensionCause?: string | null): string {
  if (status === "suspended" && suspensionCause === "admin") return "Suspended by admin";
  if (status === "suspended" && suspensionCause === "vendor_suspension") return "Suspended with vendor";
  return labelForStatus(status);
}

const PAYMENT_LABELS: Record<string, string> = {
  paid: "Paid",
  pending: "Awaiting payment",
  unpaid: "Awaiting payment",
  expired: "Payment expired",
  failed: "Payment failed",
  refunded: "Refunded",
  partially_refunded: "Part refunded",
  non_refundable: "Non-refundable (terms)",
};

/** Payment state as a short phrase that reads on its own under an order status. */
export function labelForPaymentStatus(status: string): string {
  return PAYMENT_LABELS[status?.toLowerCase?.() ?? ""] ?? labelForStatus(status);
}

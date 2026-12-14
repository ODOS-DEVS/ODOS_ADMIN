import type { AdminOrderDetail, OrderStatus } from "@/types";

/**
 * One status, explained — the redesign's third principle.
 *
 * An order carries three of them: `status` (what the shopper sees),
 * `internalStatus` (what operations sees) and `vendorStatus` (what the seller's
 * app shows). The designers found one order reading "pending" to the store,
 * "cancelled" internally and "pending" to the vendor, "with no explanation",
 * and the console used to print all three in separate tabs and leave the
 * reader to work out which was true.
 *
 * The shopper-facing `status` is the one the page leads with, because it is
 * the one a customer will quote at you. The others are only mentioned when
 * they disagree with it, and then as a stated problem rather than a third
 * opinion.
 */

/** Progression rank. A vendor behind the customer-facing state is stale. */
const RANK: Record<string, number> = {
  pending_payment: 0,
  pending: 1,
  confirmed: 2,
  processing: 3,
  ready: 4,
  out_for_delivery: 5,
  delivered: 6,
  cancelled: 7,
};

function label(status: string) {
  return status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export type StatusMismatch = {
  /** One sentence naming the disagreement and what it may cause. */
  message: string;
  /** What the vendor's app currently shows. */
  vendorLabel: string;
};

/**
 * Whether the seller is looking at a different order from everyone else.
 *
 * Only reported when it could cause someone to do the wrong thing: a vendor
 * still showing an open order after it was cancelled may pack and dispatch
 * it. A vendor merely *ahead* of the customer-facing state is normal — the
 * seller marks an order ready before the shopper's view catches up.
 */
export function findStatusMismatch(order: AdminOrderDetail): StatusMismatch | null {
  const vendor = String(order.vendorStatus ?? "");
  if (!vendor || vendor === order.status) return null;

  const vendorRank = RANK[vendor] ?? -1;
  const customerRank = RANK[order.status] ?? -1;
  if (vendorRank < 0 || customerRank < 0) return null;

  if (order.status === "cancelled" && vendor !== "cancelled") {
    return {
      vendorLabel: `${label(vendor)} (out of date)`,
      message: `The vendor app still shows this order as ${vendor.replace(
        /_/g,
        " ",
      )}. ${order.storeName} may try to pack it.`,
    };
  }

  if (vendorRank < customerRank && order.status !== "cancelled") {
    return {
      vendorLabel: `${label(vendor)} (out of date)`,
      message: `The vendor app still shows this order as ${vendor.replace(
        /_/g,
        " ",
      )}, behind the ${label(order.status).toLowerCase()} the customer sees.`,
    };
  }

  return null;
}

/** The one-line summary under the order number. */
export function describeOrder(order: AdminOrderDetail, money: (value: number) => string) {
  const parts = [
    `Placed ${new Date(order.placedAt).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })}`,
    `by ${order.customerName}`,
    `at ${order.storeName}`,
    money(order.totalAmount),
  ];

  if (order.paymentStatus === "failed") {
    parts.push(`${order.paymentLabel || "Payment"} failed`);
  } else if (order.paymentStatus === "paid" && order.paidAt) {
    parts.push("paid");
  }
  if (order.cancellationReason) {
    parts.push(`cancelled — “${order.cancellationReason}”`);
  }

  return parts.join(" · ");
}

/** What this order did to the money, said plainly. */
export function describePayoutEffect(order: AdminOrderDetail) {
  if (order.paymentStatus !== "paid") return "None — this order was never paid";
  if (order.status === "cancelled") return "Reversed — order cancelled after payment";
  if (order.status === "delivered") return "Counted towards the vendor's balance";
  return "Held until the order is delivered";
}

export const ORDER_STATUS_RANK = RANK;
export type { OrderStatus };

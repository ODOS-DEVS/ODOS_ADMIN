import { ApiError } from "@/api/client";
import type { Order, OrderStatus } from "@/types";

export const ORDER_STATUS_OPTIONS: Array<{ label: string; value: OrderStatus }> = [
  { label: "Pending", value: "pending" },
  { label: "Confirmed", value: "confirmed" },
  { label: "Processing", value: "processing" },
  { label: "Ready", value: "ready" },
  { label: "Out for delivery", value: "out_for_delivery" },
  { label: "Delivered", value: "delivered" },
  { label: "Cancelled", value: "cancelled" },
];

/**
 * The statuses this administrator can set. Cancelling now goes through the
 * cancellation service and needs `orders.cancel` (BIZ-018); without it the
 * option is left out rather than failing with a 403. An order that is already
 * cancelled keeps the option so the select still shows its current value.
 */
export function orderStatusOptionsFor(current: OrderStatus, canCancel: boolean) {
  return ORDER_STATUS_OPTIONS.filter(
    (option) => option.value !== "cancelled" || canCancel || current === "cancelled",
  );
}

/**
 * Toast copy for a refused status change. The API's own sentence is the
 * explanation (e.g. 409 "…already on its way… Start a return instead"), so it
 * is shown as is, under a title that says nothing changed.
 */
export function statusUpdateErrorToast(error: unknown, target: OrderStatus) {
  const message = error instanceof Error && error.message ? error.message : "Please try again.";
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 409 || status === 400) {
    return {
      // The reason can be a full sentence or two: leave time to read it.
      durationMs: 9000,
      title: target === "cancelled" ? "This order can't be cancelled" : "Order status not changed",
      description: message,
    };
  }
  if (status === 403) {
    return { title: "You don't have permission for this change", description: message };
  }
  return { title: "Unable to update order", description: message };
}

/** After a cancel, say where the money goes: a paid order now has a refund waiting. */
export function statusUpdateSuccessDescription(order: Pick<Order, "orderNumber" | "paymentStatus">, target: OrderStatus) {
  if (target === "cancelled" && order.paymentStatus === "paid") {
    return `${order.orderNumber} is cancelled. Its refund is in Refunds, already paid back if it came from their ODOS wallet.`;
  }
  return `${order.orderNumber} is now ${target.replace(/_/g, " ")}.`;
}

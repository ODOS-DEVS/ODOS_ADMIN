import { useEffect, useState } from "react";

import { updateOrderStatus } from "@/api/ordersApi";
import { ReasonDialog } from "@/components/delivery/DeliveryUi";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import type { Order } from "@/types";
import { formatCurrencyExact } from "@/utils/format";
import { statusUpdateSuccessDescription } from "@/utils/orderStatusUpdate";

const CANCEL_REASONS = [
  "The customer asked to cancel",
  "The shop can't supply it",
  "Ordered twice by mistake",
  "There is a problem with the payment",
];

type CancellableOrder = Pick<Order, "id" | "orderNumber" | "totalAmount" | "paymentStatus">;

/** What cancelling does to the money, in words. */
function refundWarning(order: CancellableOrder) {
  if (order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded") {
    const paid =
      order.paymentStatus === "paid"
        ? `This order is paid (${formatCurrencyExact(order.totalAmount)}), so the customer gets a refund.`
        : "Part of this order is already refunded. The customer gets a refund of what is left.";
    return `${paid} If they paid from their ODOS wallet it goes back at once. Otherwise it waits in Refunds for someone to pay it.`;
  }
  if (order.paymentStatus === "refunded") return "This order is already refunded, so no more money goes back.";
  return "This order isn't paid, so there is nothing to refund. If a payment still arrives, it is refunded.";
}

/** Cancelling an order stops it for good and can start a refund, so it needs a reason. */
export function CancelOrderDialog({
  order,
  onClose,
  onCancelled,
}: {
  order: CancellableOrder | null;
  onClose: () => void;
  onCancelled: (updated: Order) => void | Promise<void>;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [order]);

  async function cancel(reason: string) {
    if (!token || !order || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const updated = await updateOrderStatus(token, order.id, "cancelled", reason);
      showToast({
        title: "Order cancelled",
        description: statusUpdateSuccessDescription(order, "cancelled"),
        tone: "success",
      });
      onClose();
      await onCancelled(updated);
    } catch (failure) {
      // The server says why (already sent, part sent, already cancelled): keep it on screen.
      setError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ReasonDialog
      open={Boolean(order)}
      title={order ? `Cancel ${order.orderNumber}?` : "Cancel this order?"}
      description="The shop is told to stop, and the items go back in stock. This can't be undone."
      fieldLabel="Why are you cancelling it?"
      helper="Saved on the order. The customer may see it."
      quickReasons={CANCEL_REASONS}
      maxLength={500}
      confirmLabel="Cancel the order"
      danger
      isLoading={isSaving}
      error={error}
      onClose={onClose}
      onConfirm={(reason) => void cancel(reason)}
    >
      {order ? <InlineAlert tone="warning">{refundWarning(order)}</InlineAlert> : null}
    </ReasonDialog>
  );
}

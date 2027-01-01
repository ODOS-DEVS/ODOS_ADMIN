import { useState } from "react";

import { reinstateRider, suspendRider } from "@/api/deliveryAdminApi";
import { ReasonDialog } from "@/components/delivery/DeliveryUi";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";

export type RiderStatusTarget = {
  courierId: string;
  fullName: string;
  action: "suspend" | "reinstate";
  activeDeliveryId?: string | null;
};

const SUSPEND_REASONS = [
  "Customer complaint under review",
  "Repeated late or failed deliveries",
  "Documents expired",
  "Asked to pause riding",
];

/**
 * Suspend (with a required reason) and reinstate, shared by the roster and the
 * rider's profile so both say the same thing and record the same way.
 */
export function RiderStatusDialogs({
  target,
  onClose,
  onDone,
}: {
  target: RiderStatusTarget | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setError(null);
    onClose();
  };

  async function run(reason?: string) {
    if (!token || !target) return;
    setIsLoading(true);
    setError(null);
    try {
      if (target.action === "suspend") {
        await suspendRider(token, target.courierId, reason ?? "");
        showToast({
          title: `${target.fullName} is suspended`,
          description: "They've been taken offline and can't see or take deliveries.",
          tone: "success",
        });
      } else {
        await reinstateRider(token, target.courierId);
        showToast({
          title: `${target.fullName} is reinstated`,
          description: "They can go online and take deliveries again.",
          tone: "success",
        });
      }
      onDone();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <ReasonDialog
        open={target?.action === "suspend"}
        title={`Suspend ${target?.fullName ?? "this rider"}?`}
        description="They go offline straight away and can't see, claim or be given deliveries until someone reinstates them."
        fieldLabel="Why are you suspending them?"
        placeholder="e.g. Three failed deliveries this week, reviewing with the rider"
        helper="Saved to the audit log and shown on the rider's profile."
        quickReasons={SUSPEND_REASONS}
        confirmLabel="Suspend rider"
        danger
        isLoading={isLoading}
        error={error}
        onClose={close}
        onConfirm={(reason) => void run(reason)}
      >
        {target?.activeDeliveryId ? (
          <InlineAlert tone="warning">
            They are carrying a delivery right now. Reassign it from the delivery page so the customer isn't left waiting.
          </InlineAlert>
        ) : null}
      </ReasonDialog>

      <ConfirmDialog
        open={target?.action === "reinstate"}
        title={`Reinstate ${target?.fullName ?? "this rider"}?`}
        description="They can go online and take deliveries again. The suspension stays in the audit log."
        confirmLabel="Reinstate rider"
        isLoading={isLoading}
        onClose={close}
        onConfirm={() => void run()}
        extraContent={error ? <InlineAlert tone="danger">{error}</InlineAlert> : undefined}
      />
    </>
  );
}

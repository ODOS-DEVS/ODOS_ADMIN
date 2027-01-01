import { useEffect, useState } from "react";

import { ReasonDialog } from "@/components/delivery/DeliveryUi";

/** Turns down a shop's voucher, flash sale or campaign request. The shop reads the reason. */
export function RejectRequestDialog({
  open,
  name,
  effect,
  initialReason,
  onClose,
  onReject,
}: {
  open: boolean;
  /** What is being turned down, e.g. a product or voucher code. */
  name: string;
  effect: string;
  initialReason?: string | null;
  onClose: () => void;
  /** Saves it. A thrown error is shown in the dialog, which stays open. */
  onReject: (reason: string) => Promise<void>;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  async function save(reason: string) {
    setIsSaving(true);
    setError(null);
    try {
      await onReject(reason);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <ReasonDialog
      open={open}
      title={`Reject ${name}?`}
      description={effect}
      fieldLabel="Why are you rejecting it?"
      helper="The shop sees this, so say what they can do next."
      initialReason={initialReason ?? undefined}
      confirmLabel="Reject"
      danger
      isLoading={isSaving}
      error={error}
      onClose={onClose}
      onConfirm={(reason) => void save(reason)}
    />
  );
}

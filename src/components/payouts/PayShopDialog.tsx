import { useEffect, useId, useState } from "react";

import { updateVendorWithdrawalRequest } from "@/api/payoutsApi";
import type { PayoutSender } from "@/api/payoutSenderApi";
import { Button } from "@/components/ui/Button";
import { DetailField, DetailFields } from "@/components/ui/DetailList";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import type { AdminVendorWithdrawalRequest } from "@/types";
import { formatPhone } from "@/utils/deliveryLabels";
import { formatCurrencyExact } from "@/utils/format";

/** Shows where to send a shop's money, then records it with its transaction ID. */
export function PayShopDialog({
  request,
  sender,
  onClose,
  onPaid,
}: {
  request: AdminVendorWithdrawalRequest | null;
  sender: PayoutSender | null;
  onClose: () => void;
  onPaid: (request: AdminVendorWithdrawalRequest) => void;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const referenceId = useId();
  const [reference, setReference] = useState("");
  const [isTouched, setIsTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setReference("");
    setIsTouched(false);
    setError(null);
  }, [request?.id]);

  const trimmed = reference.trim();
  const referenceError =
    isTouched && trimmed.length < 4 ? "Enter the transaction ID from the payment message." : undefined;

  async function save() {
    setIsTouched(true);
    if (!token || !request || trimmed.length < 4 || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const updated = await updateVendorWithdrawalRequest(token, request.id, {
        status: "paid",
        adminNote: request.adminNote ?? null,
        confirmManualPayout: true,
        payoutReference: trimmed,
      });
      showToast({ title: "Marked as paid", description: `${updated.vendorName} has been told.`, tone: "success" });
      onPaid(updated);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(request)}
      title="Pay this shop"
      description="Send the money from your phone first. ODOS doesn't send it for you."
      onClose={() => !isSaving && onClose()}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Go back
          </Button>
          <Button onClick={() => void save()} isLoading={isSaving}>
            Mark as paid
          </Button>
        </div>
      }
    >
      {request ? (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <DetailFields columns={2}>
            <DetailField label="Shop" value={request.storeName ?? request.vendorName} />
            <DetailField label="Amount" value={formatCurrencyExact(request.amount, request.currency)} />
            <DetailField
              label="Send to"
              value={
                <span className="tabular-nums">
                  {formatPhone(request.payoutAccountNumber ?? request.payoutAccountNumberMasked)}
                </span>
              }
            />
            <DetailField label="Network or bank" value={request.payoutProvider ?? "Not specified"} />
            <DetailField label="Name on the account" value={request.payoutAccountName} />
            {sender?.is_you && sender.number_ending ? (
              <DetailField label="Pay from" value={`Your number ending ${sender.number_ending}`} />
            ) : null}
          </DetailFields>
          <InlineAlert>
            Check that the name your phone shows is {request.payoutAccountName} before you confirm the payment.
          </InlineAlert>
          <FormField
            label="Transaction ID"
            htmlFor={referenceId}
            required
            error={referenceError}
            helper="From the payment message. The shop sees it too."
          >
            <input
              id={referenceId}
              className="app-input"
              value={reference}
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setReference(event.target.value)}
              onBlur={() => setIsTouched(reference.length > 0)}
            />
          </FormField>
          {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
        </form>
      ) : null}
    </Modal>
  );
}

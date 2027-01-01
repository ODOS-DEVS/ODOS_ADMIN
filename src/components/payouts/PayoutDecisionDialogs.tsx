import { useEffect, useState } from "react";

import { updateVendorWithdrawalRequest } from "@/api/payoutsApi";
import { ReasonDialog } from "@/components/delivery/DeliveryUi";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DetailField, DetailFields } from "@/components/ui/DetailList";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import type { AdminVendorWithdrawalRequest } from "@/types";
import { formatPhone } from "@/utils/deliveryLabels";
import { formatCurrencyExact } from "@/utils/format";

export type PayoutDecision = {
  request: AdminVendorWithdrawalRequest;
  action: "reject" | "paystack";
  /** A note already typed on the page, so it isn't lost. */
  note?: string;
};

const REJECT_REASONS = [
  "The name on the account doesn't match the shop",
  "The account number is wrong",
  "More than the shop has earned",
  "The shop asked to cancel it",
];

/** Who, how much and where to. */
function PayoutSummary({ request }: { request: AdminVendorWithdrawalRequest }) {
  return (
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
    </DetailFields>
  );
}

/** Rejecting needs a reason, and sending by Paystack moves real money: neither is one click. */
export function PayoutDecisionDialogs({
  decision,
  onClose,
  onDone,
}: {
  decision: PayoutDecision | null;
  onClose: () => void;
  onDone: (updated: AdminVendorWithdrawalRequest) => void;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setError(null), [decision]);

  const request = decision?.request ?? null;
  const amount = request ? formatCurrencyExact(request.amount, request.currency) : "";
  const shop = request?.storeName ?? request?.vendorName ?? "the shop";

  const close = () => {
    if (!isSaving) onClose();
  };

  async function save(status: "rejected" | "paid", adminNote: string | null) {
    if (!token || !request || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const updated = await updateVendorWithdrawalRequest(token, request.id, { status, adminNote });
      showToast(
        status === "rejected"
          ? { title: "Withdrawal rejected", description: `${amount} is back in ${shop}'s wallet.`, tone: "success" }
          : {
              title: updated.status === "paid" ? "Sent with Paystack" : "Paystack is sending it",
              description: `${amount} to ${shop}.`,
              tone: "success",
            },
      );
      onDone(updated);
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <ReasonDialog
        open={decision?.action === "reject"}
        title="Reject this withdrawal?"
        description={`${amount} goes back to ${shop}'s wallet. This request can't be opened again, but the shop can ask for a new one.`}
        fieldLabel="Why are you rejecting it?"
        helper="Saved on the request and in the audit log."
        initialReason={decision?.note}
        quickReasons={REJECT_REASONS}
        confirmLabel="Reject withdrawal"
        danger
        isLoading={isSaving}
        error={error}
        onClose={close}
        onConfirm={(reason) => void save("rejected", reason)}
      >
        {request ? <PayoutSummary request={request} /> : null}
      </ReasonDialog>

      <ConfirmDialog
        open={decision?.action === "paystack"}
        title={`Send ${amount} with Paystack?`}
        description="Paystack sends real money as soon as you confirm. It can't be called back from here."
        confirmLabel={`Send ${amount}`}
        isLoading={isSaving}
        onClose={close}
        onConfirm={() => void save("paid", decision?.note?.trim() || request?.adminNote || null)}
        extraContent={
          request ? (
            <div className="space-y-4">
              <PayoutSummary request={request} />
              {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
            </div>
          ) : null
        }
      />
    </>
  );
}

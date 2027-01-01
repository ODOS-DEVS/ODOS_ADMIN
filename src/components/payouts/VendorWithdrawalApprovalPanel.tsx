import { useMemo, useState } from "react";

import { updateVendorWithdrawalRequest } from "@/api/payoutsApi";
import { PayoutDecisionDialogs, type PayoutDecision } from "@/components/payouts/PayoutDecisionDialogs";
import { PayShopDialog } from "@/components/payouts/PayShopDialog";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePayoutSender } from "@/hooks/usePayoutSender";
import { useToast } from "@/hooks/useToast";
import type { AdminVendorWithdrawalRequest, VendorWithdrawalStatus } from "@/types";
import { formatCurrencyExact } from "@/utils/format";

function nextStatusOptions(
  request: AdminVendorWithdrawalRequest,
): Array<{ label: string; value: VendorWithdrawalStatus }> {
  if (request.status === "pending") {
    return [
      { label: "Pending", value: "pending" },
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
    ];
  }
  if (request.status === "approved") {
    return [
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
    ];
  }
  return [{ label: request.status.replace(/_/g, " "), value: request.status }];
}

type VendorWithdrawalApprovalPanelProps = {
  request: AdminVendorWithdrawalRequest;
  onUpdated?: (request: AdminVendorWithdrawalRequest) => void;
};

export function VendorWithdrawalApprovalPanel({
  request,
  onUpdated,
}: VendorWithdrawalApprovalPanelProps) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [draftStatus, setDraftStatus] = useState<VendorWithdrawalStatus>(request.status);
  const [draftAdminNote, setDraftAdminNote] = useState(request.adminNote ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [deciding, setDeciding] = useState<PayoutDecision | null>(null);
  const { sender } = usePayoutSender();

  const isLocked = useMemo(
    () => ["paid", "processing", "rejected", "failed"].includes(request.status),
    [request.status],
  );

  async function saveStatus(
    status: VendorWithdrawalStatus,
  ) {
    if (!token) {
      return;
    }
    if (status === "rejected") {
      setDeciding({ request, action: "reject", note: draftAdminNote });
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateVendorWithdrawalRequest(token, request.id, {
        status,
        adminNote: draftAdminNote.trim() || null,
      });
      setDraftStatus(updated.status);
      setDraftAdminNote(updated.adminNote ?? "");
      onUpdated?.(updated);
      showToast({
        title: "Withdrawal updated",
        description: `${updated.vendorName} is now marked ${updated.status}.`,
        tone: "success",
      });
    } catch (error) {
      showToast({
        title: "Unable to update withdrawal",
        description: error instanceof Error ? error.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <SectionCard
      compact
      title="Admin decision"
      description="Approve the request, reject it, or confirm payout after the vendor has been paid."
    >
      {request.payoutShortfall > 0 && !isLocked ? (
        <div
          role="alert"
          className="mb-4 rounded-control border border-danger/30 bg-danger-soft p-3"
        >
          <p className="text-sm font-semibold text-danger-text">
            This payout is more than the vendor has earned
          </p>
          <p className="mt-1 text-sm text-danger-text">
            Paying {formatCurrencyExact(request.amount, request.currency)} would be{" "}
            {formatCurrencyExact(request.payoutShortfall, request.currency)} more than{" "}
            {request.vendorName} has earned. They have earned{" "}
            {formatCurrencyExact(request.walletLifetimeEarnings, request.currency)} and been
            paid {formatCurrencyExact(request.walletTotalWithdrawn, request.currency)} of it
            already. A refund was most likely settled after this withdrawal was
            requested.
          </p>
          <p className="mt-2 text-sm text-danger-text">
            The payout will be refused if you try to send it. Reject this request and
            ask the vendor to raise a new one for the amount now available.
          </p>
        </div>
      ) : null}

      {request.walletAvailableBalance < 0 ? (
        <div
          role="alert"
          className="mb-4 rounded-control border border-warning/30 bg-warning-soft p-3"
        >
          <p className="text-sm font-semibold text-warning-text">
            This vendor&apos;s balance is negative
          </p>
          <p className="mt-1 text-sm text-warning-text">
            Available balance is{" "}
            {formatCurrencyExact(request.walletAvailableBalance, request.currency)}. A refund
            has been taken against money this vendor had already withdrawn or reserved.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {request.status === "pending" ? (
          <>
            <Button
              variant="primary"
              isLoading={isSaving}
              onClick={() => void saveStatus("approved")}
            >
              Approve withdrawal
            </Button>
            <Button
              variant="secondary"
              isLoading={isSaving}
              onClick={() => void saveStatus("rejected")}
            >
              Reject
            </Button>
          </>
        ) : null}
        {request.status === "approved" ? (
          <>
            {request.youPay ? (
              <Button onClick={() => setIsPaying(true)}>Pay this shop</Button>
            ) : sender?.payer_id ? (
              <p className="text-sm text-textMuted">Waiting for {sender.payer_name?.split(" ")[0]}</p>
            ) : null}
            {sender?.automatic_ready && request.youPay ? (
              <Button
                variant="secondary"
                onClick={() => setDeciding({ request, action: "paystack", note: draftAdminNote })}
              >
                Send via Paystack
              </Button>
            ) : null}
          </>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[220px,1fr]">
        <div>
          <label className="mb-2 block text-xs text-textMuted">
            Status
          </label>
          <FilterSelect
            value={draftStatus}
            onChange={(event) =>
              setDraftStatus(event.target.value as VendorWithdrawalStatus)
            }
            options={nextStatusOptions(request)}
            disabled={isLocked}
          />
        </div>
        <div>
          <label className="mb-2 block text-xs text-textMuted">
            Admin note
          </label>
          <textarea
            value={draftAdminNote}
            onChange={(event) => setDraftAdminNote(event.target.value)}
            rows={4}
            className="app-textarea min-h-[120px]"
            placeholder="Explain the approval, rejection, or payout decision."
            disabled={isLocked}
          />
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <Button
          isLoading={isSaving}
          disabled={isLocked}
          onClick={() => void saveStatus(draftStatus)}
        >
          Save update
        </Button>
      </div>
      <PayShopDialog
        request={isPaying ? request : null}
        sender={sender}
        onClose={() => setIsPaying(false)}
        onPaid={(updated) => {
          setDraftStatus(updated.status);
          onUpdated?.(updated);
        }}
      />
      <PayoutDecisionDialogs
        decision={deciding}
        onClose={() => setDeciding(null)}
        onDone={(updated) => {
          setDraftStatus(updated.status);
          setDraftAdminNote(updated.adminNote ?? "");
          onUpdated?.(updated);
        }}
      />
    </SectionCard>
  );
}

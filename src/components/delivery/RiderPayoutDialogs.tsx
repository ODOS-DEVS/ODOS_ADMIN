import { useEffect, useId, useState } from "react";

import { approveRiderPayout, markRiderPayoutPaid, rejectRiderPayout } from "@/api/deliveryAdminApi";
import { ReasonDialog } from "@/components/delivery/DeliveryUi";
import { Button } from "@/components/ui/Button";
import { DetailField, DetailFields } from "@/components/ui/DetailList";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import type { RiderPayout } from "@/types/delivery";
import { formatPhone, momoNetworkLabel } from "@/utils/deliveryLabels";
import { formatDateTime } from "@/utils/format";
import { formatMoney } from "@/utils/money";

export type RiderPayoutAction = "approve" | "reject" | "pay";

export type RiderPayoutTarget = { payout: RiderPayout; action: RiderPayoutAction };

const REJECT_REASONS = [
  "MoMo number doesn't match the rider's name",
  "Wallet balance is under review",
  "Asked for more than the wallet holds",
  "Rider asked to cancel it",
];

/** Who, how much and where to, shown at the top of every payout dialog. */
function PayoutSummary({ payout }: { payout: RiderPayout }) {
  return (
    <div className="space-y-3">
      {payout.riderSuspendedReason ? (
        <InlineAlert tone="warning">
          This rider is suspended: {payout.riderSuspendedReason}. Look into it before sending money.
        </InlineAlert>
      ) : null}
      <DetailFields columns={2}>
        <DetailField label="Rider" value={payout.riderName} />
        <DetailField label="Amount" value={<span className="tabular-nums">{formatMoney(payout.amount)}</span>} />
        <DetailField
          label="Mobile money number"
          value={<span className="tabular-nums">{formatPhone(payout.momoNumber)}</span>}
        />
        <DetailField label="Network" value={momoNetworkLabel(payout.network, payout.networkRaw)} />
        <DetailField label="Requested" value={payout.requestedAt ? formatDateTime(payout.requestedAt) : "—"} />
        {payout.walletAvailableBalance !== null ? (
          <DetailField
            label="Left in their wallet"
            value={<span className="tabular-nums">{formatMoney(payout.walletAvailableBalance)}</span>}
          />
        ) : null}
      </DetailFields>
    </div>
  );
}

/**
 * Approve, reject (with a reason) and mark paid (with the MoMo reference) for
 * one rider payout. Approving and paying are separate steps on purpose, as for
 * vendor payouts: the person who approves needn't be the one who sends money.
 */
export function RiderPayoutDialogs({
  target,
  onClose,
  onDone,
}: {
  target: RiderPayoutTarget | null;
  onClose: () => void;
  onDone: (updated: RiderPayout | null) => void;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const referenceId = useId();
  const noteId = useId();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [referenceTouched, setReferenceTouched] = useState(false);

  const payout = target?.payout ?? null;
  const action = target?.action ?? null;

  useEffect(() => {
    setError(null);
    setReference("");
    setNote("");
    setReferenceTouched(false);
  }, [target]);

  const close = () => {
    if (isLoading) return;
    onClose();
  };

  async function run(kind: RiderPayoutAction, input?: string) {
    if (!token || !payout) return;
    setIsLoading(true);
    setError(null);
    try {
      let updated: RiderPayout | null;
      if (kind === "approve") {
        updated = await approveRiderPayout(token, payout.id, input);
        showToast({
          title: "Payout approved",
          description: `Send ${formatMoney(payout.amount)} to ${payout.riderName}, then mark it paid.`,
          tone: "success",
        });
      } else if (kind === "reject") {
        updated = await rejectRiderPayout(token, payout.id, input ?? "");
        showToast({
          title: "Payout rejected",
          description: `${formatMoney(payout.amount)} goes back to ${payout.riderName}'s wallet.`,
          tone: "success",
        });
      } else {
        updated = await markRiderPayoutPaid(token, payout.id, input ?? "");
        showToast({
          title: "Marked as paid",
          description: `${payout.riderName} has been told the money is on its way.`,
          tone: "success",
        });
      }
      onDone(updated);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  const trimmedReference = reference.trim();
  const referenceError =
    referenceTouched && trimmedReference.length < 4 ? "Enter the transaction ID from the MoMo receipt." : undefined;

  const submitPaid = () => {
    setReferenceTouched(true);
    if (trimmedReference.length < 4 || isLoading) return;
    void run("pay", trimmedReference);
  };

  return (
    <>
      <Modal
        open={action === "approve" && Boolean(payout)}
        title="Approve this payout?"
        description="Approving holds the amount in the rider's wallet. Nothing is sent yet: you send the money by mobile money, then mark it paid."
        onClose={close}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={isLoading}>
              Go back
            </Button>
            <Button
              onClick={() => void run("approve", note)}
              isLoading={isLoading}
              disabled={Boolean(payout?.riderSuspendedReason) && !note.trim()}
            >
              Approve payout
            </Button>
          </div>
        }
      >
        {payout ? (
          <div className="space-y-4">
            <PayoutSummary payout={payout} />
            {payout.riderSuspendedReason ? (
              <FormField
                label="Why can this go out?"
                htmlFor={noteId}
                required
                helper="What a rider earned stays theirs, so it's held, not taken. This is saved to the audit log."
              >
                <textarea
                  id={noteId}
                  className="app-textarea"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </FormField>
            ) : null}
            {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
          </div>
        ) : null}
      </Modal>

      <ReasonDialog
        open={action === "reject" && Boolean(payout)}
        title="Reject this payout?"
        description={
          payout
            ? `${formatMoney(payout.amount)} goes back to ${payout.riderName}'s wallet and they can ask again.`
            : ""
        }
        fieldLabel="Why are you rejecting it?"
        placeholder="e.g. The MoMo number is registered to someone else"
        helper="The rider sees this in the app. It's also saved to the audit log."
        quickReasons={REJECT_REASONS}
        confirmLabel="Reject payout"
        danger
        isLoading={isLoading}
        error={error}
        onClose={close}
        onConfirm={(reason) => void run("reject", reason)}
      >
        {payout ? <PayoutSummary payout={payout} /> : null}
      </ReasonDialog>

      <Modal
        open={action === "pay" && Boolean(payout)}
        title="Mark this payout as paid?"
        description="Only do this after the money has left. ODOS doesn't send it for you."
        onClose={close}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={close} disabled={isLoading}>
              Go back
            </Button>
            <Button onClick={submitPaid} isLoading={isLoading}>
              Mark as paid
            </Button>
          </div>
        }
      >
        {payout ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              submitPaid();
            }}
          >
            <PayoutSummary payout={payout} />
            <InlineAlert>
              Send {formatMoney(payout.amount)} to {formatPhone(payout.momoNumber)} on{" "}
              {momoNetworkLabel(payout.network, payout.networkRaw)}. Check the name the network shows matches{" "}
              {payout.riderName} before you confirm.
            </InlineAlert>
            <FormField
              label="MoMo transaction ID"
              htmlFor={referenceId}
              required
              error={referenceError}
              helper="From the confirmation message. The rider sees it, so they can match it to their own receipt."
            >
              <input
                id={referenceId}
                className="app-input"
                value={reference}
                maxLength={120}
                autoComplete="off"
                spellCheck={false}
                aria-required="true"
                aria-invalid={referenceError ? true : undefined}
                onChange={(event) => setReference(event.target.value)}
                onBlur={() => setReferenceTouched(true)}
              />
            </FormField>
            {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
          </form>
        ) : null}
      </Modal>
    </>
  );
}

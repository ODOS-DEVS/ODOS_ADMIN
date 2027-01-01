import { useEffect, useId, useState, type ReactNode } from "react";

import { savePayoutSender, type PayoutSender } from "@/api/payoutSenderApi";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";

/** Who pays and from which number, above the steps. `children` is the steps. */
export function PayoutSenderNote({
  sender,
  onChange,
  children,
}: {
  sender: PayoutSender | null;
  onChange: (sender: PayoutSender) => void;
  children: ReactNode;
}) {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 rounded-control border border-line bg-surfaceMuted px-3.5 py-2.5 text-[13.5px]">
      <div className="min-w-0 flex-1 basis-72">
        <p className="font-medium text-ink">
          {sender?.payer_id
            ? `${sender.is_you ? "You pay" : `${sender.payer_name} pays`} withdrawals from the mobile money number ending ${sender.number_ending}`
            : "Withdrawals are paid by hand"}
        </p>
        <p className="mt-1 max-w-[80ch] text-textMuted">{children}</p>
      </div>
      {sender?.can_edit ? (
        <Button variant="secondary" className="h-8 px-3 text-[13px] max-sm:h-11" onClick={() => setIsEditing(true)}>
          {sender.payer_id ? "Change who pays" : "Choose who pays"}
        </Button>
      ) : null}
      {sender ? (
        <PayoutSenderDialog open={isEditing} sender={sender} onClose={() => setIsEditing(false)} onSaved={onChange} />
      ) : null}
    </div>
  );
}

function PayoutSenderDialog({
  open,
  sender,
  onClose,
  onSaved,
}: {
  open: boolean;
  sender: PayoutSender;
  onClose: () => void;
  onSaved: (sender: PayoutSender) => void;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const payerFieldId = useId();
  const endingFieldId = useId();
  const [payerId, setPayerId] = useState("");
  const [ending, setEnding] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPayerId(sender.payer_id ?? "");
    setEnding(sender.number_ending ?? "");
    setError(null);
  }, [open, sender]);

  const isReady = !payerId || ending.length >= 2;

  async function save() {
    if (!token || !isReady || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      onSaved(await savePayoutSender(token, payerId || null, payerId ? ending : ""));
      showToast({ title: "Saved who pays withdrawals", tone: "success" });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "That didn't save. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Who pays withdrawals?"
      description="Shops and riders are paid by hand from one phone. Only this person can mark a withdrawal as paid."
      onClose={() => !isSaving && onClose()}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Go back
          </Button>
          <Button onClick={() => void save()} isLoading={isSaving} disabled={!isReady}>
            Save
          </Button>
        </div>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FormField label="Person" htmlFor={payerFieldId}>
          <FilterSelect
            id={payerFieldId}
            className="!w-full"
            value={payerId}
            onChange={(event) => setPayerId(event.target.value)}
            options={[
              { value: "", label: "Anyone who may process payouts" },
              ...sender.candidates.map(({ id, name, email }) => ({ value: id, label: `${name} (${email})` })),
            ]}
          />
        </FormField>
        {payerId ? (
          <FormField
            label="Last digits of the number they pay from"
            htmlFor={endingFieldId}
            required
            helper="Two to four digits, such as 05. It is saved with every payment."
          >
            <input
              id={endingFieldId}
              className="app-input max-w-[8rem] tabular-nums"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={ending}
              onChange={(event) => setEnding(event.target.value.replace(/\D/g, ""))}
            />
          </FormField>
        ) : null}
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      </form>
    </Modal>
  );
}

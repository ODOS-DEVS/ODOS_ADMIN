import type { DisputeOutcome } from "@/api/adminServicesApi";
import { formatCurrencyExact } from "@/utils/format";

/** What each outcome does to the money, as the server does it. */
function outcomeChoices(amountHeld: number) {
  const amount = formatCurrencyExact(amountHeld);
  const nothingHeld = "Nothing is held on this booking, so no money moves.";
  return [
    {
      value: "completed" as const,
      title: "The work stands: pay the provider",
      detail:
        amountHeld > 0
          ? `The ${amount} held, less ODOS's commission, goes to the provider's wallet straight away.`
          : nothingHeld,
    },
    {
      value: "cancelled" as const,
      title: "The work does not stand: refund the customer",
      detail:
        amountHeld > 0
          ? `The full ${amount} goes to the customer's ODOS wallet straight away. The booking is cancelled and the provider gets nothing.`
          : `The booking is cancelled. ${nothingHeld}`,
    },
  ];
}

/** Toast copy once a dispute is settled. */
export function disputeSettledToast(outcome: DisputeOutcome, amountHeld: number) {
  const amount = formatCurrencyExact(amountHeld);
  if (amountHeld <= 0) return { title: "Dispute settled", description: "Nothing was held, so no money moved." };
  return outcome === "completed"
    ? { title: "Provider paid", description: `${amount}, less commission, went to the provider's wallet.` }
    : { title: "Customer refunded", description: `${amount} went to the customer's ODOS wallet.` };
}

/** Picks who wins a dispute. Nothing is chosen at first: either answer moves money for good. */
export function DisputeOutcomeField({
  amountHeld,
  value,
  onChange,
}: {
  amountHeld: number;
  value: DisputeOutcome | null;
  onChange: (outcome: DisputeOutcome) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-[13px] font-medium text-textStrong">
        Outcome (required, can&apos;t be undone)
      </legend>
      {outcomeChoices(amountHeld).map((choice) => (
        <label
          key={choice.value}
          className="flex cursor-pointer items-start gap-2.5 rounded-card border border-line p-3"
        >
          <input
            type="radio"
            name="dispute-outcome"
            checked={value === choice.value}
            onChange={() => onChange(choice.value)}
            className="mt-0.5"
          />
          <span>
            <span className="block text-[13.5px] font-medium text-textStrong">{choice.title}</span>
            <span className="block text-[12.5px] text-textMuted">{choice.detail}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

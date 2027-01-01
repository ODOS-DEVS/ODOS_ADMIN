import { requestJson } from "@/api/client";

/** Who sends withdrawals by hand, and the last digits of the number they pay from. */
export type PayoutSender = {
  payer_id: string | null;
  payer_name: string | null;
  number_ending: string | null;
  is_you: boolean;
  /** Whether shops can be paid automatically through Paystack. */
  automatic_ready: boolean;
  can_edit: boolean;
  candidates: Array<{ id: string; name: string; email: string }>;
};

const PATH = "/admin/payouts/sender";

export function getPayoutSender(token: string) {
  return requestJson<PayoutSender>(PATH, { token });
}

export function savePayoutSender(token: string, payerId: string | null, numberEnding: string) {
  return requestJson<PayoutSender>(PATH, {
    method: "PUT",
    token,
    body: JSON.stringify({ payer_id: payerId, number_ending: numberEnding }),
  });
}

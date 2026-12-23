/**
 * Plain-English names for treasury ledger entry kinds
 * (ODOS_MOBILE_BACKEND/app/controllers/finance_controller.py). The raw kind
 * used to show as "vendor delivery fee reserved", which reads as ODOS holding
 * a fee rather than owing it to the vendor (D11).
 */
const LEDGER_KIND_LABELS: Record<string, string> = {
  customer_payment_received: "Customer payment received",
  processor_fee_recorded: "Payment processor fee",
  vendor_liability_reserved: "Owed to vendors for goods",
  vendor_delivery_fee_reserved: "Delivery fees owed to vendors",
  platform_commission_earned: "ODOS commission earned",
  refund_cash_out: "Refund paid to customer",
  vendor_liability_reversed: "Vendor amount reversed by a refund",
  // D26 / BIZ-045: the vendor's share of delivery fees handed back on a refund.
  vendor_delivery_fee_reversed: "Delivery fee returned (refund)",
  platform_commission_reversed: "ODOS commission reversed by a refund",
  vendor_payout_paid: "Payout paid to vendor",
};

export function labelForLedgerKind(kind: string): string {
  if (LEDGER_KIND_LABELS[kind]) return LEDGER_KIND_LABELS[kind];
  const words = kind.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

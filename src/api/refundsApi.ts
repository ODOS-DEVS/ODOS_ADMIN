import { createPaginatedAdminApi } from "@/api/createPaginatedAdminApi";
import { requestJson } from "@/api/client";

/**
 * The refund desk.
 *
 * KutanaPay exposes no refund endpoint, so money going back to a shopper is a
 * person making a transfer by hand and then recording it here. That shapes this
 * whole module: the list carries who to pay and how much, and marking one paid
 * demands the transfer reference, because without it "refunded" is just a word
 * somebody typed.
 */

export type AdminRefund = {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  itemsAmount: number;
  deliveryAmount: number;
  discountWithheld: number;
  gatewayFeeWithheld: number;
  reasonCode?: string | null;
  reasonNote?: string | null;
  /** Present only once the money has actually moved. */
  providerReference?: string | null;
  failureReason?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
  orderId: string;
  orderNumber: string;
  customerName?: string | null;
  customerPhone?: string | null;
  /** Set when the refund covers one shop's package rather than the whole order. */
  vendorUserId?: string | null;
  vendorName?: string | null;
  orderTotal: number;
  orderRefundedTotal: number;
};

type BackendRefund = {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  items_amount?: number;
  delivery_amount?: number;
  discount_withheld?: number;
  gateway_fee_withheld?: number;
  reason_code?: string | null;
  reason_note?: string | null;
  provider_reference?: string | null;
  failure_reason?: string | null;
  confirmed_at?: string | null;
  created_at: string;
  order_id: string;
  order_number: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  vendor_user_id?: string | null;
  vendor_name?: string | null;
  order_total?: number;
  order_refunded_total?: number;
};

const mapRefund = (r: BackendRefund): AdminRefund => ({
  id: r.id,
  reference: r.reference,
  amount: r.amount,
  currency: r.currency,
  status: r.status,
  itemsAmount: r.items_amount ?? 0,
  deliveryAmount: r.delivery_amount ?? 0,
  discountWithheld: r.discount_withheld ?? 0,
  gatewayFeeWithheld: r.gateway_fee_withheld ?? 0,
  reasonCode: r.reason_code ?? null,
  reasonNote: r.reason_note ?? null,
  providerReference: r.provider_reference ?? null,
  failureReason: r.failure_reason ?? null,
  confirmedAt: r.confirmed_at ?? null,
  createdAt: r.created_at,
  orderId: r.order_id,
  orderNumber: r.order_number,
  customerName: r.customer_name ?? null,
  customerPhone: r.customer_phone ?? null,
  vendorUserId: r.vendor_user_id ?? null,
  vendorName: r.vendor_name ?? null,
  orderTotal: r.order_total ?? 0,
  orderRefundedTotal: r.order_refunded_total ?? 0,
});

const refundsApi = createPaginatedAdminApi<BackendRefund, AdminRefund>({
  path: "/admin/order-refunds",
  bareArrayPages: true,
  mapItem: mapRefund,
});

export const getRefundsPage = refundsApi.getPage;
export const getAllRefunds = refundsApi.getAll;

/**
 * Records that the money actually went back.
 *
 * The provider reference is the only evidence the transfer happened, so the API
 * rejects the call without one.
 */
export const markRefundPaid = (
  token: string,
  refundId: string,
  providerReference: string,
  note?: string | null,
) =>
  requestJson<BackendRefund>(`/admin/order-refunds/${refundId}/paid`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider_reference: providerReference, note: note ?? null }),
  }).then(mapRefund);

/**
 * Pays the refund into the shopper's ODOS wallet. No reference is typed: ODOS
 * makes this transfer itself and the wallet transaction it creates is the proof.
 */
export const payRefundToWallet = (token: string, refundId: string, note?: string | null) =>
  requestJson<BackendRefund>(`/admin/order-refunds/${refundId}/pay-to-wallet`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note: note ?? null }),
  }).then(mapRefund);

/** A transfer that did not go through. The order stays cancelled either way. */
export const markRefundFailed = (token: string, refundId: string, reason: string) =>
  requestJson<BackendRefund>(`/admin/order-refunds/${refundId}/failed`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason }),
  }).then(mapRefund);

/* ---------- Cancellation requests awaiting a decision ---------- */

/**
 * A held cancellation request.
 *
 * These are the escalation queue: a request becomes held when the vendor had
 * already accepted the order, and an admin resolving one is how a shopper is
 * protected from a vendor who simply never answers.
 */
export type AdminCancellationRequest = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  total: number;
  customerName: string;
  customerPhone?: string | null;
  vendorStage: string;
  cancellationStatus: string;
  requestedAt?: string | null;
  requestedRole?: string | null;
  reasonCode?: string | null;
  reasonNote?: string | null;
  refundStatus: string;
  placedAt: string;
};

/** The subset of OrderRead this queue reads. The route returns the full shape. */
type BackendCancellationOrder = {
  id: string;
  order_number: string;
  status: string;
  vendor_status: string;
  payment_status: string;
  total_amount: number;
  address_full_name: string;
  address_phone: string;
  cancellation_status?: string;
  cancellation_requested_at?: string | null;
  cancellation_requested_role?: string | null;
  cancellation_reason_code?: string | null;
  cancellation_reason?: string | null;
  refund_status?: string;
  placed_at: string;
};

const mapCancellationRequest = (o: BackendCancellationOrder): AdminCancellationRequest => ({
  id: o.id,
  orderNumber: o.order_number,
  status: o.status,
  paymentStatus: o.payment_status,
  total: o.total_amount,
  customerName: o.address_full_name,
  customerPhone: o.address_phone ?? null,
  vendorStage: o.vendor_status,
  cancellationStatus: o.cancellation_status ?? "none",
  requestedAt: o.cancellation_requested_at ?? null,
  requestedRole: o.cancellation_requested_role ?? null,
  reasonCode: o.cancellation_reason_code ?? null,
  reasonNote: o.cancellation_reason ?? null,
  refundStatus: o.refund_status ?? "not_applicable",
  placedAt: o.placed_at,
});

const cancellationsApi = createPaginatedAdminApi<
  BackendCancellationOrder,
  AdminCancellationRequest
>({
  path: "/admin/cancellation-requests",
  bareArrayPages: true,
  mapItem: mapCancellationRequest,
});

export const getCancellationRequestsPage = cancellationsApi.getPage;
export const getAllCancellationRequests = cancellationsApi.getAll;

/**
 * Resolves a request the vendor has left sitting.
 *
 * Approving stops the order and opens a refund if money was taken; declining
 * keeps it alive. The note reaches the shopper, so a decline needs one.
 */
export const decideCancellation = (
  token: string,
  orderId: string,
  approve: boolean,
  note?: string | null,
) =>
  requestJson<unknown>(`/admin/orders/${orderId}/cancellation-decision`, {
    token,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approve, note: note ?? null }),
  });

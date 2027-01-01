import type {
  AdminOrderDetail,
  AdminReturnRequest,
  Order,
  OrderStatus,
} from "@/types";
import { mapAdminReturnRequest, mapOrder, mapOrderDetail } from "@/api/mappers";
import { createPaginatedAdminApi } from "@/api/createPaginatedAdminApi";
import { requestJson } from "@/api/client";

type BackendOrder = {
  id: string;
  order_number: string;
  customer_name: string;
  store_name: string;
  total_amount: number;
  status: OrderStatus;
  payment_status: Order["paymentStatus"];
  created_at: string;
};

const ordersListApi = createPaginatedAdminApi<BackendOrder, Order>({
  path: "/admin/orders",
  mapItem: mapOrder,
});

export const getOrdersPage = ordersListApi.getPage;
export const getOrders = ordersListApi.getAll;

export async function getOrder(
  token: string,
  orderId: string,
): Promise<AdminOrderDetail> {
  const order = await requestJson<{
    id: string;
    order_number: string;
    customer_name: string;
    store_name: string;
    total_amount: number;
    status: OrderStatus;
    payment_status: Order["paymentStatus"];
    created_at: string;
    customer_id: string;
    customer_email: string;
    customer_phone_number?: string | null;
    customer_avatar_url?: string | null;
    source: string;
    internal_status: OrderStatus;
    vendor_status: OrderStatus | string;
    subtotal_amount: number;
    shipping_amount: number;
    discount_amount: number;
    delivery_method: string;
    delivery_method_label: string;
    progress?: number | null;
    tracking_eta?: string | null;
    cancellation_reason?: string | null;
    delivery_status: string;
    dispatched_at?: string | null;
    confirmation_method?: string | null;
    delivery_problem_reason?: string | null;
    delivery_problem_reported_at?: string | null;
    auto_release_at?: string | null;
    settlement_status: string;
    address_full_name: string;
    address_phone: string;
    address_street: string;
    address_line?: string | null;
    address_city: string;
    address_region: string;
    payment_type: string;
    payment_label: string;
    payment_provider: string;
    payment_reference?: string | null;
    payment_network?: string | null;
    payment_phone?: string | null;
    payment_last4?: string | null;
    voucher_id?: string | null;
    voucher_code?: string | null;
    voucher_title?: string | null;
    placed_at: string;
    paid_at?: string | null;
    delivered_at?: string | null;
    cancelled_at?: string | null;
    refunded_at?: string | null;
    updated_at: string;
    items: Array<{
      id: string;
      product_id: string;
      title: string;
      category?: string | null;
      image_url?: string | null;
      image_key?: string | null;
      quantity: number;
      unit_price: number;
      line_total: number;
      selected_color?: string | null;
      selected_size?: string | null;
    }>;
    return_requests: Array<{
      id: string;
      order_id: string;
      order_number: string;
      order_item_id: string;
      product_id: string;
      product_title: string;
      product_image_url?: string | null;
      product_image_key?: string | null;
      store_name: string;
      user_id: string;
      customer_name: string;
      customer_email: string;
      request_type: string;
      status: string;
      quantity: number;
      reason: string;
      details?: string | null;
      evidence_image_urls?: string[] | null;
      admin_note?: string | null;
      refund_amount?: number | null;
      reviewed_by_user_id?: string | null;
      reviewed_by_name?: string | null;
      reviewed_at?: string | null;
      resolved_at?: string | null;
      created_at: string;
      updated_at: string;
    }>;
    timeline?: Array<{
      id: string;
      status: string;
      actor_role: string;
      actor_id?: string | null;
      note?: string | null;
      event_metadata?: Record<string, unknown> | null;
      occurred_at: string;
    }>;
  }>(`/admin/orders/${orderId}`, { token });
  return mapOrderDetail(order);
}

export async function updateOrderStatus(
  token: string,
  orderId: string,
  status: OrderStatus,
  note?: string,
) {
  const order = await requestJson<{
    id: string;
    order_number: string;
    customer_name: string;
    store_name: string;
    total_amount: number;
    status: OrderStatus;
    payment_status: Order["paymentStatus"];
    created_at: string;
  }>(`/admin/orders/${orderId}/status`, {
    method: "PATCH",
    token,
    body: JSON.stringify(note ? { status, note } : { status }),
  });
  return mapOrder(order);
}

/**
 * Mark delivered an order that never went through dispatch (D17). The plain
 * status change refuses that with 409 ORDER_NOT_DISPATCHED. Needs orders.cancel;
 * the reason (5–500 characters) is audited as "delivered (forced)".
 */
export async function forceDeliverOrder(token: string, orderId: string, reason: string) {
  const order = await requestJson<{
    id: string;
    order_number: string;
    customer_name: string;
    store_name: string;
    total_amount: number;
    status: OrderStatus;
    payment_status: Order["paymentStatus"];
    created_at: string;
  }>(`/admin/orders/${orderId}/force-deliver`, {
    method: "POST",
    token,
    body: JSON.stringify({ reason }),
  });
  return mapOrder(order);
}

type BackendReturnRequest = {
  id: string;
  order_id: string;
  order_number: string;
  order_item_id: string;
  product_id: string;
  product_title: string;
  product_image_url?: string | null;
  product_image_key?: string | null;
  store_name: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  request_type: string;
  status: string;
  quantity: number;
  reason: string;
  details?: string | null;
  evidence_image_urls?: string[] | null;
  admin_note?: string | null;
  refund_amount?: number | null;
  reviewed_by_user_id?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
};

const returnRequestsListApi = createPaginatedAdminApi<
  BackendReturnRequest,
  AdminReturnRequest
>({
  path: "/admin/returns",
  mapItem: mapAdminReturnRequest,
});

export const getReturnRequestsPage = returnRequestsListApi.getPage;
export const getReturnRequests = returnRequestsListApi.getAll;

export async function getReturnRequest(
  token: string,
  requestId: string,
): Promise<AdminReturnRequest> {
  const request = await requestJson<BackendReturnRequest>(
    `/admin/returns/${requestId}`,
    { token },
  );
  return mapAdminReturnRequest(request);
}

export async function updateReturnRequest(
  token: string,
  requestId: string,
  payload: {
    status: AdminReturnRequest["status"];
    adminNote?: string | null;
    refundAmount?: number | null;
    /** The shop doesn't want the item back, so settle without it. */
    waiveReturn?: boolean;
  },
): Promise<AdminReturnRequest> {
  const request = await requestJson<{
    id: string;
    order_id: string;
    order_number: string;
    order_item_id: string;
    product_id: string;
    product_title: string;
    product_image_url?: string | null;
    product_image_key?: string | null;
    store_name: string;
    user_id: string;
    customer_name: string;
    customer_email: string;
    request_type: string;
    status: string;
    quantity: number;
    reason: string;
    details?: string | null;
    evidence_image_urls?: string[] | null;
    admin_note?: string | null;
    refund_amount?: number | null;
    reviewed_by_user_id?: string | null;
    reviewed_by_name?: string | null;
    reviewed_at?: string | null;
    resolved_at?: string | null;
    created_at: string;
    updated_at: string;
  }>(`/admin/returns/${requestId}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({
      status: payload.status,
      admin_note: payload.adminNote ?? null,
      refund_amount: payload.refundAmount ?? null,
      waive_return: payload.waiveReturn ?? false,
    }),
  });
  return mapAdminReturnRequest(request);
}

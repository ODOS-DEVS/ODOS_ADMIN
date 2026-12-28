import type { Vendor } from "@/types";
import { mapVendor } from "@/api/mappers";
import { createPaginatedAdminApi } from "@/api/createPaginatedAdminApi";
import { requestJson } from "@/api/client";

type BackendVendor = {
  id: string;
  user_id: string;
  business_name: string;
  business_category: string;
  status: Vendor["status"];
  email: string;
  phone_number: string | null;
  total_stores: number;
  total_products: number;
  total_orders: number;
  total_sales: number;
  joined_at: string;
  open_orders?: number | null;
  open_order_numbers?: string[] | null;
};

const vendorsListApi = createPaginatedAdminApi<BackendVendor, Vendor>({
  path: "/admin/vendors",
  mapItem: mapVendor,
});

export const getVendorsPage = vendorsListApi.getPage;
export const getVendors = vendorsListApi.getAll;

export async function getVendor(token: string, vendorId: string): Promise<Vendor> {
  const vendor = await requestJson<BackendVendor>(`/admin/vendors/${vendorId}`, { token });
  return mapVendor(vendor);
}

export async function updateVendorStatus(
  token: string,
  vendorId: string,
  status: Vendor["status"],
) {
  const vendor = await requestJson<BackendVendor>(`/admin/vendors/${vendorId}/status`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ status }),
  });
  return mapVendor(vendor);
}

export type CancelOpenOrdersResult = {
  /** Order numbers whose packages from this vendor were cancelled (refund + restock opened). */
  cancelled: string[];
  refundsOpened: number;
  /** Already dispatched — not cancellable here; follow up by hand. */
  leftInTransit: string[];
  failed: string[];
};

/** BIZ-020: cancel and refund every undispatched package of a suspended vendor. Needs orders.cancel. */
export async function cancelVendorOpenOrders(token: string, vendorId: string, note?: string) {
  const result = await requestJson<{
    cancelled: string[];
    refunds_opened: number;
    left_in_transit: string[];
    failed: string[];
  }>(`/admin/vendors/${vendorId}/cancel-open-orders`, {
    method: "POST",
    token,
    body: JSON.stringify(note ? { note } : {}),
  });
  return {
    cancelled: result.cancelled ?? [],
    refundsOpened: result.refunds_opened ?? 0,
    leftInTransit: result.left_in_transit ?? [],
    failed: result.failed ?? [],
  } satisfies CancelOpenOrdersResult;
}

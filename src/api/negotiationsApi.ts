import { createPaginatedAdminApi } from "@/api/createPaginatedAdminApi";
import { requestJson } from "@/api/client";

export type NegotiationOffer = {
  id: string;
  actorRole: "customer" | "vendor";
  unitPrice: number;
  quantity: number;
  message?: string | null;
  status: string;
  createdAt: string;
  respondedAt?: string | null;
};

export type NegotiationAgreement = {
  id: string;
  reference: string;
  listedUnitPrice: number;
  agreedUnitPrice: number;
  quantity: number;
  currency: string;
  status: string;
  acceptedAt: string;
  expiresAt: string;
  secondsRemaining: number;
  orderNumber?: string | null;
  usedAt?: string | null;
};

export type AdminNegotiation = {
  id: string;
  reference: string;
  status: string;
  productId: string;
  productTitle: string;
  productImageUrl?: string | null;
  storeId: string;
  storeName?: string | null;
  vendorUserId: string;
  vendorName?: string | null;
  customerUserId: string;
  customerName?: string | null;
  listedUnitPrice: number;
  latestOfferPrice?: number | null;
  agreedUnitPrice?: number | null;
  quantity?: number | null;
  agreementReference?: string | null;
  agreementStatus?: string | null;
  orderNumber?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminNegotiationDetail = AdminNegotiation & {
  currentListedPrice?: number | null;
  productIsNegotiable: boolean;
  selectedColor?: string | null;
  selectedSize?: string | null;
  offers: NegotiationOffer[];
  agreement?: NegotiationAgreement | null;
};

export type NegotiationStats = {
  total: number;
  open: number;
  agreed: number;
  completed: number;
  rejected: number;
  expired: number;
  agreementsLive: number;
  agreementsUsed: number;
  agreementsExpired: number;
  negotiableProducts: number;
  deepestDiscountReference?: string | null;
  deepestDiscountPercent?: number | null;
};

type BackendOffer = {
  id: string;
  actor_role: "customer" | "vendor";
  unit_price: number;
  quantity: number;
  message?: string | null;
  status: string;
  created_at: string;
  responded_at?: string | null;
};

type BackendAgreement = {
  id: string;
  reference: string;
  listed_unit_price: number;
  agreed_unit_price: number;
  quantity: number;
  currency: string;
  status: string;
  accepted_at: string;
  expires_at: string;
  seconds_remaining?: number;
  order_number?: string | null;
  used_at?: string | null;
};

type BackendNegotiation = {
  id: string;
  reference: string;
  status: string;
  product_id: string;
  product_title: string;
  product_image_url?: string | null;
  store_id: string;
  store_name?: string | null;
  vendor_user_id: string;
  vendor_name?: string | null;
  customer_user_id: string;
  customer_name?: string | null;
  listed_unit_price: number;
  latest_offer_price?: number | null;
  agreed_unit_price?: number | null;
  quantity?: number | null;
  agreement_reference?: string | null;
  agreement_status?: string | null;
  order_number?: string | null;
  created_at: string;
  updated_at: string;
};

type BackendDetail = BackendNegotiation & {
  current_listed_price?: number | null;
  product_is_negotiable: boolean;
  selected_color?: string | null;
  selected_size?: string | null;
  offers: BackendOffer[];
  agreement?: BackendAgreement | null;
};

function mapOffer(row: BackendOffer): NegotiationOffer {
  return {
    id: row.id,
    actorRole: row.actor_role,
    unitPrice: row.unit_price,
    quantity: row.quantity,
    message: row.message ?? null,
    status: row.status,
    createdAt: row.created_at,
    respondedAt: row.responded_at ?? null,
  };
}

function mapAgreement(row: BackendAgreement): NegotiationAgreement {
  return {
    id: row.id,
    reference: row.reference,
    listedUnitPrice: row.listed_unit_price,
    agreedUnitPrice: row.agreed_unit_price,
    quantity: row.quantity,
    currency: row.currency,
    status: row.status,
    acceptedAt: row.accepted_at,
    expiresAt: row.expires_at,
    secondsRemaining: row.seconds_remaining ?? 0,
    orderNumber: row.order_number ?? null,
    usedAt: row.used_at ?? null,
  };
}

function mapNegotiation(row: BackendNegotiation): AdminNegotiation {
  return {
    id: row.id,
    reference: row.reference,
    status: row.status,
    productId: row.product_id,
    productTitle: row.product_title,
    productImageUrl: row.product_image_url ?? null,
    storeId: row.store_id,
    storeName: row.store_name ?? null,
    vendorUserId: row.vendor_user_id,
    vendorName: row.vendor_name ?? null,
    customerUserId: row.customer_user_id,
    customerName: row.customer_name ?? null,
    listedUnitPrice: row.listed_unit_price,
    latestOfferPrice: row.latest_offer_price ?? null,
    agreedUnitPrice: row.agreed_unit_price ?? null,
    quantity: row.quantity ?? null,
    agreementReference: row.agreement_reference ?? null,
    agreementStatus: row.agreement_status ?? null,
    orderNumber: row.order_number ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const listApi = createPaginatedAdminApi<BackendNegotiation, AdminNegotiation>({
  path: "/admin/negotiations",
  mapItem: mapNegotiation,
});

export const getNegotiationsPage = listApi.getPage;

export async function getNegotiationStats(token: string): Promise<NegotiationStats> {
  const row = await requestJson<{
    total: number;
    open: number;
    agreed: number;
    completed: number;
    rejected: number;
    expired: number;
    agreements_live: number;
    agreements_used: number;
    agreements_expired: number;
    negotiable_products: number;
    deepest_discount_reference?: string | null;
    deepest_discount_percent?: number | null;
  }>("/admin/negotiations/stats", { token });
  return {
    total: row.total,
    open: row.open,
    agreed: row.agreed,
    completed: row.completed,
    rejected: row.rejected,
    expired: row.expired,
    agreementsLive: row.agreements_live,
    agreementsUsed: row.agreements_used,
    agreementsExpired: row.agreements_expired,
    negotiableProducts: row.negotiable_products,
    deepestDiscountReference: row.deepest_discount_reference ?? null,
    deepestDiscountPercent: row.deepest_discount_percent ?? null,
  };
}

export async function getNegotiationDetail(
  token: string,
  negotiationId: string,
): Promise<AdminNegotiationDetail> {
  const row = await requestJson<BackendDetail>(`/admin/negotiations/${negotiationId}`, { token });
  return {
    ...mapNegotiation(row),
    currentListedPrice: row.current_listed_price ?? null,
    productIsNegotiable: Boolean(row.product_is_negotiable),
    selectedColor: row.selected_color ?? null,
    selectedSize: row.selected_size ?? null,
    offers: (row.offers ?? []).map(mapOffer),
    agreement: row.agreement ? mapAgreement(row.agreement) : null,
  };
}

/**
 * Stop (or restart) new haggling. Agreements already struck are deliberately left alone by
 * the API — ending one somebody is relying on is a separate, explicit action.
 */
export async function setProductNegotiable(
  token: string,
  productId: string,
  enabled: boolean,
  reason?: string,
) {
  return requestJson<{ product_id: string; is_negotiable: boolean }>(
    `/admin/negotiations/products/${productId}/negotiable`,
    {
      method: "POST",
      token,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled, reason: reason ?? null }),
    },
  );
}

export async function setVendorNegotiable(
  token: string,
  vendorUserId: string,
  enabled: boolean,
  reason?: string,
) {
  return requestJson<{ vendor_user_id: string; is_negotiable: boolean; products_changed: number }>(
    `/admin/negotiations/vendors/${vendorUserId}/negotiable`,
    {
      method: "POST",
      token,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled, reason: reason ?? null }),
    },
  );
}

/** Void a live agreed price. The API refuses one already spent on an order. */
export async function cancelAgreement(token: string, agreementId: string, reason?: string) {
  return requestJson<{ agreement_id: string; status: string }>(
    `/admin/negotiations/agreements/${agreementId}/cancel`,
    {
      method: "POST",
      token,
      headers: { "Content-Type": "application/json" },
      // `enabled` is ignored here — the three moderation actions share one payload shape
      // rather than carrying three near-identical schemas.
      body: JSON.stringify({ enabled: false, reason: reason ?? null }),
    },
  );
}

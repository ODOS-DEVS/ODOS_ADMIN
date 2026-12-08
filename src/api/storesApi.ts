import type { AdminStoreDetail, Store, StoreStatus } from "@/types";
import { mapStore, mapStoreDetail } from "@/api/mappers";
import { createPaginatedAdminApi } from "@/api/createPaginatedAdminApi";
import { API_BASE_URL, requestJson } from "@/api/client";

export type CreateStoreInput = {
  name: string;
  slug?: string;
  description: string;
  category: string;
  audienceSlugs?: string[] | null;
  marketId?: string | null;
  location?: string | null;
  region: string;
  city: string;
  status: StoreStatus;
  logoImageFile?: File | null;
  bannerImageFile?: File | null;
};

type BackendStore = {
  id: string;
  vendor_id: string | null;
  name: string;
  slug: string;
  description: string;
  category: string;
  audience_slugs?: string[] | null;
  market_id: string | null;
  location: string | null;
  region: string;
  city: string;
  banner_image?: string | null;
  logo_image?: string | null;
  status: StoreStatus;
  created_at: string;
  /** unverified | pending | verified -- whether ODOS read this business's certificate. */
  verification_status?: string | null;
  verified_at?: string | null;
  has_business_certificate?: boolean | null;
  /** Deletion is reversible for a grace period; the deadline is computed server-side. */
  deleted_at?: string | null;
  restore_deadline?: string | null;
  can_restore?: boolean | null;
};

const storesListApi = createPaginatedAdminApi<BackendStore, Store>({
  path: "/admin/stores",
  mapItem: mapStore,
});

export const getStoresPage = storesListApi.getPage;
export const getStores = storesListApi.getAll;

export async function getStore(
  token: string,
  storeId: string,
): Promise<AdminStoreDetail> {
  const store = await requestJson<{
    id: string;
    vendor_id: string | null;
    name: string;
    slug: string;
    description: string;
    category: string;
    audience_slugs?: string[] | null;
    market_id: string | null;
    location: string | null;
    region: string;
    city: string;
    banner_image?: string | null;
    logo_image?: string | null;
    status: StoreStatus;
    created_at: string;
    vendor_name?: string | null;
    vendor_email?: string | null;
    vendor_phone_number?: string | null;
    market_name?: string | null;
    updated_at: string;
    products: Array<{
      id: string;
      name: string;
      status: "pending" | "active" | "hidden" | "suspended";
      price: number;
      old_price?: number | null;
      discount?: string | null;
      stock: number;
      category: string;
      subcategory?: string | null;
      images: string[];
      created_at: string;
      updated_at: string;
    }>;
    stats: {
      total_products: number;
      active_products: number;
      pending_products: number;
      hidden_products: number;
      total_orders: number;
      total_sales: number;
    };
  }>(`/admin/stores/${storeId}`, { token });
  return mapStoreDetail(store);
}

export async function createStore(token: string, input: CreateStoreInput) {
  const formData = new FormData();
  formData.append("name", input.name.trim());
  formData.append("description", input.description.trim());
  formData.append("category", input.category.trim());
  formData.append("region", input.region.trim());
  formData.append("city", input.city.trim());
  formData.append("status", input.status);
  if (input.slug?.trim()) {
    formData.append("slug", input.slug.trim());
  }
  if (input.marketId?.trim()) {
    formData.append("market_id", input.marketId.trim());
  }
  if (input.location?.trim()) {
    formData.append("location", input.location.trim());
  }
  if (input.audienceSlugs?.length) {
    formData.append("audience_slugs", input.audienceSlugs.join(", "));
  }
  if (input.logoImageFile) {
    formData.append("logo_image", input.logoImageFile);
  }
  if (input.bannerImageFile) {
    formData.append("banner_image", input.bannerImageFile);
  }

  const store = await requestJson<{
    id: string;
    vendor_id: string | null;
    name: string;
    slug: string;
    description: string;
    category: string;
    audience_slugs?: string[] | null;
    market_id: string | null;
    location: string | null;
    region: string;
    city: string;
    banner_image?: string | null;
    logo_image?: string | null;
    status: StoreStatus;
    created_at: string;
  }>("/admin/stores", {
    method: "POST",
    token,
    body: formData,
  });
  return mapStore(store);
}

export async function updateStoreStatus(
  token: string,
  storeId: string,
  status: StoreStatus,
) {
  const store = await requestJson<{
    id: string;
    vendor_id: string | null;
    name: string;
    slug: string;
    description: string;
    category: string;
    market_id: string | null;
    location: string | null;
    region: string;
    city: string;
    banner_image?: string | null;
    logo_image?: string | null;
    status: StoreStatus;
    created_at: string;
  }>(`/admin/stores/${storeId}/status`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ status }),
  });
  return mapStore(store);
}

/**
 * Grant or take back the verified badge.
 *
 * The server refuses to grant it to a shop with no certificate on file, so the
 * badge always points at a document someone read. That refusal arrives as a 400
 * and is shown to the admin rather than swallowed.
 */
export async function updateStoreVerification(
  token: string,
  storeId: string,
  verified: boolean,
) {
  const store = await requestJson<BackendStore>(
    `/admin/stores/${storeId}/verification`,
    {
      method: "PATCH",
      token,
      body: JSON.stringify({ verified }),
    },
  );
  return mapStore(store);
}

/**
 * The business certificate, as a blob to open in a new tab.
 *
 * Not an <img src> or a link: the document has no public URL by design, and it
 * is served only to a caller carrying an admin token. `requestJson` is not used
 * because the response is a PDF or an image, not JSON.
 *
 * The caller must revoke the object URL it creates.
 */
export async function fetchStoreCertificate(token: string, storeId: string) {
  const response = await fetch(`${API_BASE_URL}/admin/stores/${storeId}/certificate`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) {
    // The body is JSON on failure even though success is a file.
    let detail = "We couldn't open that certificate.";
    try {
      const payload = (await response.json()) as { detail?: string };
      if (payload.detail) detail = payload.detail;
    } catch {
      // Keep the default: an unparseable error body is still an error.
    }
    throw new Error(detail);
  }

  const blob = await response.blob();
  return { url: URL.createObjectURL(blob), contentType: blob.type };
}

/**
 * Close a shop. Reversible for a grace period -- see `restoreStore`.
 *
 * Its products leave every shopper surface with it, and past orders keep their
 * records, so this is a closure rather than an erasure.
 */
export async function deleteStore(token: string, storeId: string) {
  const store = await requestJson<BackendStore>(`/admin/stores/${storeId}`, {
    method: "DELETE",
    token,
  });
  return mapStore(store);
}

/** Bring a closed shop back, while its grace period lasts. */
export async function restoreStore(token: string, storeId: string) {
  const store = await requestJson<BackendStore>(`/admin/stores/${storeId}/restore`, {
    method: "POST",
    token,
  });
  return mapStore(store);
}

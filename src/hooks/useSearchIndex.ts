import { useCallback, useEffect, useRef, useState } from "react";

import { getOrdersPage } from "@/api/ordersApi";
import { getProductsPage } from "@/api/productsApi";
import { getStoresPage } from "@/api/storesApi";
import { getUsersPage } from "@/api/usersApi";
import { getVendorsPage } from "@/api/vendorsApi";
import { ApiError } from "@/api/client";
import { indexRecords, type Indexed } from "@/components/search/searchMatch";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import type { AdminUser, Order, Product, Store, Vendor } from "@/types";
import type { AdminPage } from "@/types/pagination";

/**
 * Records for the command palette, fetched the first time it opens and kept
 * in memory for two minutes.
 *
 * The admin list endpoints take only limit/offset (no search parameter), so
 * search runs here over the newest records of each kind. Each kind is capped
 * at `RECORD_CAP`; the palette says so when a list was cut short.
 */

export type SearchGroupKey = "orders" | "users" | "vendors" | "stores" | "products";

export type SearchRecord =
  | { kind: "orders"; item: Order }
  | { kind: "users"; item: AdminUser }
  | { kind: "vendors"; item: Vendor }
  | { kind: "stores"; item: Store }
  | { kind: "products"; item: Product };

type GroupState = {
  status: "idle" | "loading" | "ready" | "error" | "forbidden";
  records: Array<Indexed<SearchRecord>>;
  truncated: boolean;
};

const CACHE_MS = 2 * 60_000;
export const RECORD_CAP = 1000;
const PAGE = 100;

export const GROUP_FEATURE: Record<SearchGroupKey, string> = {
  orders: "orders",
  users: "users",
  vendors: "vendors",
  stores: "stores",
  products: "products",
};

const cache = new Map<string, { at: number; records: Array<Indexed<SearchRecord>>; truncated: boolean }>();

async function fetchCapped<T>(fetchPage: (offset: number, limit: number) => Promise<AdminPage<T>>) {
  const all: T[] = [];
  let hasMore = true;
  while (hasMore && all.length < RECORD_CAP) {
    const page = await fetchPage(all.length, PAGE);
    all.push(...page.items);
    hasMore = page.has_more && page.items.length > 0;
  }
  return { items: all.slice(0, RECORD_CAP), truncated: hasMore || all.length > RECORD_CAP };
}

const loaders: Record<
  SearchGroupKey,
  (token: string) => Promise<{ records: Array<Indexed<SearchRecord>>; truncated: boolean }>
> = {
  orders: async (token) => {
    const { items, truncated } = await fetchCapped((offset, limit) => getOrdersPage(token, { offset, limit }));
    const records = indexRecords<SearchRecord>(
      items.map((item) => ({ kind: "orders", item })),
      (r) => (r.item as Order).orderNumber,
      (r) => {
        const o = r.item as Order;
        return [o.id, o.customerName, o.storeName];
      },
    );
    return { records, truncated };
  },
  users: async (token) => {
    const { items, truncated } = await fetchCapped((offset, limit) => getUsersPage(token, { offset, limit }));
    const records = indexRecords<SearchRecord>(
      items.map((item) => ({ kind: "users", item })),
      (r) => (r.item as AdminUser).fullName,
      (r) => {
        const u = r.item as AdminUser;
        return [u.email, u.phone, u.phone?.replace(/\s+/g, ""), u.id];
      },
    );
    return { records, truncated };
  },
  vendors: async (token) => {
    const { items, truncated } = await fetchCapped((offset, limit) => getVendorsPage(token, { offset, limit }));
    const records = indexRecords<SearchRecord>(
      items.map((item) => ({ kind: "vendors", item })),
      (r) => (r.item as Vendor).businessName,
      (r) => {
        const v = r.item as Vendor;
        return [v.email, v.phoneNumber, v.businessCategory, v.id];
      },
    );
    return { records, truncated };
  },
  stores: async (token) => {
    const { items, truncated } = await fetchCapped((offset, limit) => getStoresPage(token, { offset, limit }));
    const records = indexRecords<SearchRecord>(
      items.map((item) => ({ kind: "stores", item })),
      (r) => (r.item as Store).name,
      (r) => {
        const s = r.item as Store;
        return [s.slug, s.city, s.region, s.category, s.location, s.id];
      },
    );
    return { records, truncated };
  },
  products: async (token) => {
    const { items, truncated } = await fetchCapped((offset, limit) => getProductsPage(token, { offset, limit }));
    const records = indexRecords<SearchRecord>(
      items.map((item) => ({ kind: "products", item })),
      (r) => (r.item as Product).name,
      (r) => {
        const p = r.item as Product;
        return [p.storeName, p.vendorName, p.category, p.id];
      },
    );
    return { records, truncated };
  },
};

const EMPTY: GroupState = { status: "idle", records: [], truncated: false };

export function useSearchIndex(active: boolean) {
  const { token } = useAdminAuth();
  const { canAccess, isLoadingPermissions } = useAdminPermissions();
  const [groups, setGroups] = useState<Record<SearchGroupKey, GroupState>>(() => {
    const initial = {} as Record<SearchGroupKey, GroupState>;
    (Object.keys(loaders) as SearchGroupKey[]).forEach((key) => {
      const hit = cache.get(key);
      initial[key] = hit ? { status: "ready", records: hit.records, truncated: hit.truncated } : EMPTY;
    });
    return initial;
  });
  const inFlight = useRef(new Set<SearchGroupKey>());

  const load = useCallback(
    (key: SearchGroupKey) => {
      if (!token || inFlight.current.has(key)) return;
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < CACHE_MS) {
        setGroups((current) => ({ ...current, [key]: { status: "ready", records: hit.records, truncated: hit.truncated } }));
        return;
      }
      inFlight.current.add(key);
      setGroups((current) => ({
        ...current,
        [key]: { ...current[key], status: current[key].records.length ? "ready" : "loading" },
      }));
      loaders[key](token)
        .then(({ records, truncated }) => {
          cache.set(key, { at: Date.now(), records, truncated });
          setGroups((current) => ({ ...current, [key]: { status: "ready", records, truncated } }));
        })
        .catch((error) => {
          const forbidden = error instanceof ApiError && error.status === 403;
          setGroups((current) => ({
            ...current,
            [key]: { ...current[key], status: forbidden ? "forbidden" : current[key].records.length ? "ready" : "error" },
          }));
        })
        .finally(() => inFlight.current.delete(key));
    },
    [token],
  );

  useEffect(() => {
    if (!active || isLoadingPermissions) return;
    (Object.keys(loaders) as SearchGroupKey[]).forEach((key) => {
      if (canAccess(GROUP_FEATURE[key])) load(key);
    });
  }, [active, canAccess, isLoadingPermissions, load]);

  const retry = useCallback((key: SearchGroupKey) => load(key), [load]);

  return { groups, canAccess, retry };
}

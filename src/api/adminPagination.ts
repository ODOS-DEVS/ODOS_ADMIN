import type { AdminListParams, AdminPage } from "@/types/pagination";

export const ADMIN_PAGE_SIZE = 15;

/**
 * Rows per request when fetching a whole collection.
 *
 * `ADMIN_PAGE_SIZE` is how many rows a table shows at once -- a display
 * decision. It was also being used to *fetch* with, and `fetchAllAdminPages`
 * walks pages sequentially, so a collection of 510 notifications meant 34
 * round trips one after another. Measured at 19.7 seconds to largest
 * contentful paint on /notifications, and 11.5 on /products.
 *
 * 100 is the server's ceiling (`MAX_ADMIN_PAGE_SIZE`; 101 returns 422), which
 * turns those 34 requests into 6.
 */
export const ADMIN_FETCH_PAGE_SIZE = 100;

/** Accepts paginated `{ items, has_more }` or legacy bare arrays from older backends. */
export function normalizeAdminPageResponse<T>(
  payload: AdminPage<T> | T[] | null | undefined,
): AdminPage<T> {
  if (Array.isArray(payload)) {
    return { items: payload, has_more: false };
  }

  if (payload && Array.isArray(payload.items)) {
    const hasMore =
      "has_more" in payload
        ? Boolean(payload.has_more)
        : Boolean((payload as { hasMore?: boolean }).hasMore);

    return {
      items: payload.items,
      has_more: hasMore,
    };
  }

  return { items: [], has_more: false };
}

export function buildAdminListQuery(params: AdminListParams = {}) {
  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "" || value === "all") {
      return;
    }
    search.set(key, String(value));
  });

  const query = search.toString();
  return query ? `?${query}` : "";
}

const MAX_ADMIN_PAGES = 200;

export async function fetchAllAdminPages<T>(
  fetchPage: (offset: number, limit: number) => Promise<AdminPage<T>>,
  pageSize = ADMIN_FETCH_PAGE_SIZE,
): Promise<T[]> {
  const all: T[] = [];
  let offset = 0;
  let hasMore = true;
  let pagesFetched = 0;

  while (hasMore) {
    if (pagesFetched >= MAX_ADMIN_PAGES) {
      break;
    }
    pagesFetched += 1;

    const page = await fetchPage(offset, pageSize);
    const items = page.items ?? [];
    if (items.length === 0) {
      break;
    }

    all.push(...items);
    offset += items.length;
    hasMore = page.has_more && items.length >= pageSize;
  }

  return all;
}

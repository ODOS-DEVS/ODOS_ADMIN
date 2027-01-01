import {
  ADMIN_PAGE_SIZE,
  buildAdminListQuery,
  fetchAllAdminPages,
  normalizeAdminPageResponse,
} from "@/api/adminPagination";
import { requestJson } from "@/api/client";
import type { AdminListParams, AdminPage } from "@/types/pagination";

export function createPaginatedAdminApi<TBackend, TDomain>({
  path,
  mapItem,
  bareArrayPages = false,
}: {
  path: string;
  mapItem: (item: TBackend) => TDomain;
  /**
   * The route pages with limit/offset but answers with a plain array, so a full
   * page is the only sign that more rows follow. Without this the list stops
   * after the first page.
   */
  bareArrayPages?: boolean;
}) {
  async function getPage(token: string, params: AdminListParams = {}) {
    const query = { limit: ADMIN_PAGE_SIZE, ...params };
    const raw = await requestJson<AdminPage<TBackend> | TBackend[]>(
      `${path}${buildAdminListQuery(query)}`,
      { token },
    );
    const page = normalizeAdminPageResponse(raw);
    const has_more = bareArrayPages && Array.isArray(raw) ? raw.length >= Number(query.limit) : page.has_more;
    return { ...page, has_more, items: page.items.map(mapItem) };
  }

  async function getAll(token: string) {
    return fetchAllAdminPages((offset, limit) => getPage(token, { offset, limit }));
  }

  return { getPage, getAll };
}

import { getPaymentTransactionsPage } from "@/api/financeApi";
import { getOrdersPage } from "@/api/ordersApi";
import { ADMIN_FETCH_PAGE_SIZE } from "@/api/adminPagination";
import { requestJson } from "@/api/client";
import type { AdminPaymentTransaction, Order } from "@/types";

/**
 * Read-only windows over the order and payment lists, for the dashboard and
 * analytics derivations.
 *
 * Both lists come back newest first (`created_at DESC` on the server), so we
 * page until the oldest row on a page is older than the window start and stop
 * there. That keeps a 7-day dashboard to one request on a quiet marketplace,
 * and a 180-day comparison to a handful.
 *
 * `truncated` is true when the page cap was hit before reaching the window
 * start: every figure derived from such a window must say it covers only the
 * newest rows, never pretend to be the whole period.
 */
export type ListWindow<T> = {
  rows: T[];
  since: string;
  truncated: boolean;
};

const MAX_WINDOW_PAGES = 20; // 2,000 rows at the server's 100-row ceiling

async function pageUntil<T>(
  fetchPage: (offset: number, limit: number) => Promise<{ items: T[]; has_more: boolean }>,
  createdAt: (row: T) => string,
  since: Date,
): Promise<ListWindow<T>> {
  const sinceMs = since.getTime();
  const rows: T[] = [];
  let offset = 0;
  for (let page = 0; page < MAX_WINDOW_PAGES; page += 1) {
    const result = await fetchPage(offset, ADMIN_FETCH_PAGE_SIZE);
    const items = result.items ?? [];
    let reachedStart = false;
    for (const item of items) {
      if (new Date(createdAt(item)).getTime() < sinceMs) {
        reachedStart = true;
        break;
      }
      rows.push(item);
    }
    if (reachedStart || !result.has_more || items.length < ADMIN_FETCH_PAGE_SIZE) {
      return { rows, since: since.toISOString(), truncated: false };
    }
    offset += items.length;
  }
  return { rows, since: since.toISOString(), truncated: true };
}

/** Orders placed on or after `since`, newest first. */
export function getOrdersSince(token: string, since: Date) {
  return pageUntil<Order>(
    (offset, limit) => getOrdersPage(token, { offset, limit }),
    (order) => order.createdAt,
    since,
  );
}

/** Payment attempts created on or after `since`, newest first. */
export function getPaymentsSince(token: string, since: Date) {
  return pageUntil<AdminPaymentTransaction>(
    (offset, limit) => getPaymentTransactionsPage(token, { offset, limit }),
    (payment) => payment.createdAt,
    since,
  );
}

/** Midnight (local) `days` days before today; `days = 0` is today's midnight. */
export function startOfDayOffset(days: number, from = new Date()) {
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() - days);
}

export type CustomerSegment = {
  segment: string;
  userCount: number;
  avgLifetimeSpend: number;
  avgOrderValue: number;
  avgOrders: number;
  avgChurnRisk: number | null;
};

/**
 * Customer segments as the segmentation service actually returns them.
 * (The older `getSegmentsOverview` type names `engagement_score`; the payload
 * carries `avg_engagement_score`, `avg_orders` and `avg_churn_risk`.)
 */
export async function getCustomerSegments(token: string) {
  const payload = await requestJson<{
    total_users: number;
    total_lifetime_spend?: number;
    segments: Array<{
      segment: string;
      user_count: number;
      avg_lifetime_spend: number;
      avg_order_value: number;
      avg_orders?: number;
      avg_churn_risk?: number;
    }>;
  }>("/customer-segmentation/overview", { token });
  return {
    totalUsers: payload.total_users,
    totalLifetimeSpend: payload.total_lifetime_spend ?? null,
    segments: payload.segments.map<CustomerSegment>((segment) => ({
      segment: segment.segment,
      userCount: segment.user_count,
      avgLifetimeSpend: segment.avg_lifetime_spend,
      avgOrderValue: segment.avg_order_value,
      avgOrders: segment.avg_orders ?? 0,
      avgChurnRisk: segment.avg_churn_risk ?? null,
    })),
  };
}

export async function getChurnRiskCount(token: string, threshold = 0.7) {
  const payload = await requestJson<{ count: number }>(
    `/customer-segmentation/churn-risk?threshold=${threshold}&limit=50`,
    { token },
  );
  return payload.count;
}

type BackendCategoryRow = { category: string; revenue: number; orders: number; avg_rating: number };

/**
 * Revenue by category. The endpoint returns `{ categories: [...] }`; the older
 * `marketplaceAnalyticsApi.getCategoryPerformance` expects a bare array, throws
 * on `.map`, and its caller swallows that into "no category has revenue". This
 * reader accepts either shape.
 */
export async function getCategoryRevenue(token: string, limit = 8) {
  const payload = await requestJson<BackendCategoryRow[] | { categories: BackendCategoryRow[] }>(
    `/admin/analytics/categories?limit=${limit}`,
    { token },
  );
  const rows = Array.isArray(payload) ? payload : payload.categories ?? [];
  return rows.map((row) => ({
    category: row.category,
    revenue: row.revenue,
    orders: row.orders,
    avgRating: row.avg_rating,
  }));
}

import { getPaymentTransactionsPage } from "@/api/financeApi";
import { getOrdersPage } from "@/api/ordersApi";
import { ADMIN_FETCH_PAGE_SIZE } from "@/api/adminPagination";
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

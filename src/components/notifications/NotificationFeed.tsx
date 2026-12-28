import clsx from "clsx";
import { useMemo, useState, type ReactNode } from "react";

import {
  categorizeNotification,
  groupByCalendarDay,
  type NotificationCategory,
} from "@/components/notifications/alertModel";
import { NotificationRow } from "@/components/notifications/NotificationRows";
import { normalize, tokenize } from "@/components/search/searchMatch";
import { SearchInput } from "@/components/ui/SearchInput";
import type { NotificationItem } from "@/types";

export type FeedFilter = "all" | "unread" | NotificationCategory;

const FILTERS: Array<{ id: FeedFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "order", label: "Orders" },
  { id: "payout", label: "Payouts" },
  { id: "vendor", label: "Vendors" },
  { id: "user", label: "Users" },
  { id: "store", label: "Stores" },
  { id: "system", label: "System" },
];

const EMPTY_COPY: Record<FeedFilter, string> = {
  all: "Order, payout, vendor, store, account and system events will appear here as they happen.",
  unread: "You have read everything loaded here. New events arrive unread.",
  order: "Order events, such as new orders, cancellations and deliveries, will appear here.",
  payout: "Payout and withdrawal events will appear here.",
  vendor: "Vendor sign-ups, applications and status changes will appear here.",
  user: "Customer account events will appear here.",
  store: "Store openings and changes will appear here.",
  system: "Platform messages, bookings and security events will appear here.",
};

/**
 * The full-width notification list: filters by kind, search within, grouped
 * by day, mark read one at a time or all at once.
 *
 * `typeFilter`/`onTypeFilterChange` let a page keep its filter in its own
 * state (and so keep any control it already had wired to it).
 */
export function NotificationFeed({
  items,
  isLoading,
  error,
  onRetry,
  onOpen,
  onMarkRead,
  onMarkAll,
  markLoadingId,
  markingAll = false,
  filter: controlledFilter,
  onFilterChange,
  footer,
  title = "Activity",
}: {
  items: NotificationItem[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onOpen: (item: NotificationItem) => void;
  onMarkRead: (item: NotificationItem) => void;
  onMarkAll: (items: NotificationItem[]) => void;
  markLoadingId?: string | null;
  markingAll?: boolean;
  filter?: FeedFilter;
  onFilterChange?: (filter: FeedFilter) => void;
  footer?: ReactNode;
  title?: string;
}) {
  const [localFilter, setLocalFilter] = useState<FeedFilter>("all");
  const filter = controlledFilter ?? localFilter;
  const setFilter = onFilterChange ?? setLocalFilter;
  const [query, setQuery] = useState("");
  const tokens = useMemo(() => tokenize(query), [query]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: items.length, unread: 0 };
    for (const item of items) {
      if (!item.read) result.unread += 1;
      const category = categorizeNotification(item);
      result[category] = (result[category] ?? 0) + 1;
    }
    return result;
  }, [items]);

  const visible = useMemo(() => {
    return items.filter((item) => {
      if (filter === "unread" && item.read) return false;
      if (filter !== "all" && filter !== "unread" && categorizeNotification(item) !== filter) return false;
      if (tokens.length) {
        const text = normalize(`${item.title} ${item.message}`);
        return tokens.every((token) => text.includes(token));
      }
      return true;
    });
  }, [filter, items, tokens]);

  const groups = useMemo(() => groupByCalendarDay(visible, (item) => item.createdAt), [visible]);
  const unreadVisible = visible.filter((item) => !item.read);

  return (
    <section className="overflow-hidden rounded-card border border-line bg-surface" aria-label={title}>
      <div className="flex flex-col gap-3 border-b border-lineSoft px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          <p className="text-[12.5px] text-textMuted">
            {visible.length.toLocaleString()} shown, {counts.unread.toLocaleString()} unread of {items.length.toLocaleString()} loaded
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SearchInput
            placeholder="Search notifications"
            aria-label="Search notifications"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full sm:w-64"
          />
          <button
            type="button"
            onClick={() => onMarkAll(unreadVisible)}
            disabled={unreadVisible.length === 0 || markingAll}
            className="h-9 shrink-0 whitespace-nowrap rounded-control border border-lineStrong bg-surface px-3 text-[13.5px] font-medium text-ink transition-colors hover:bg-surfaceMuted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:text-textSubtle disabled:hover:bg-surface max-sm:min-h-11"
          >
            {markingAll ? "Marking…" : unreadVisible.length > 0 ? `Mark ${unreadVisible.length} as read` : "All read"}
          </button>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Filter notifications"
        className="relative flex gap-1 overflow-x-auto border-b border-lineSoft px-3 py-2 sm:px-4"
      >
        {FILTERS.map((option) => {
          const active = filter === option.id;
          const count = counts[option.id] ?? 0;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(option.id)}
              className={clsx(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-control px-2.5 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 max-sm:h-10",
                active ? "bg-navSelected font-medium text-ink" : "text-ink2 hover:bg-navHover hover:text-ink",
              )}
            >
              {option.label}
              <span className="text-[12.5px] tabular-nums text-textMuted">{count.toLocaleString()}</span>
            </button>
          );
        })}
      </div>

      {isLoading && items.length === 0 ? (
        <ul aria-busy="true" aria-label="Loading notifications" className="divide-y divide-lineSoft">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="flex gap-3 px-5 py-3">
              <span className="mt-[7px] size-2 rounded-full bg-lineSoft" />
              <span className="flex-1 space-y-2">
                <span className="block h-3.5 w-1/3 rounded bg-lineSoft" />
                <span className="block h-3 w-2/3 rounded bg-lineSoft" />
              </span>
            </li>
          ))}
        </ul>
      ) : error ? (
        <div className="px-5 py-10 text-center">
          <p className="text-[14px] font-medium text-ink">Notifications did not load</p>
          <p className="mt-1 text-[13px] text-textMuted">{error}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 h-9 rounded-control border border-lineStrong bg-surface px-3 text-[13.5px] font-medium text-ink hover:bg-surfaceMuted"
            >
              Try again
            </button>
          ) : null}
        </div>
      ) : visible.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-[14px] font-medium text-ink">
            {query.trim() ? `No notifications match “${query.trim()}”` : "Nothing here yet"}
          </p>
          <p className="mx-auto mt-1 max-w-[52ch] text-[13px] text-textMuted">
            {query.trim() ? "Search looks at the title and message of the notifications loaded on this page." : EMPTY_COPY[filter]}
          </p>
        </div>
      ) : (
        <div>
          {groups.map((group) => (
            <div key={group.label}>
              <h3 className="sticky top-14 z-[1] border-b border-lineSoft bg-surfaceMuted px-4 py-1.5 text-[12.5px] font-medium text-textMuted sm:px-5">
                {group.label}
                <span className="ml-2 tabular-nums">{group.items.length}</span>
              </h3>
              <ul className="divide-y divide-lineSoft">
                {group.items.map((item) => (
                  <NotificationRow
                    key={item.id}
                    item={item}
                    highlightTokens={tokens}
                    onOpen={() => onOpen(item)}
                    onMarkRead={() => onMarkRead(item)}
                    markLoading={markLoadingId === item.id}
                    showMarkButton
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {footer}
    </section>
  );
}

import clsx from "clsx";
import {
  Clock,
  CornerDownLeft,
  History,
  ListFilter,
  Package,
  Search,
  ShoppingBag,
  Store as StoreIcon,
  UserCog,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";

import { navGroups } from "@/components/layout/navGroups";
import { highlight, indexRecords, normalize, searchIndexed, tokenize } from "@/components/search/searchMatch";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { GROUP_FEATURE, RECORD_CAP, useSearchIndex, type SearchGroupKey, type SearchRecord } from "@/hooks/useSearchIndex";
import type { AdminUser, Order, Product, Store, Vendor } from "@/types";
import { formatCurrency } from "@/utils/format";

const RECENT_QUERIES_KEY = "odos_admin_search_recent";
const RECENT_RECORDS_KEY = "odos_admin_search_recent_records";
const PER_GROUP = 5;

type RecentRecord = { kind: SearchGroupKey | "page"; id: string; title: string; subtitle?: string; route: string };

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

const QUICK_ACTIONS: Array<{ id: string; label: string; hint: string; route: string; feature: string; keywords: string }> = [
  { id: "confirm-orders", label: "Confirm pending orders", hint: "Orders not yet confirmed", route: "/orders/full?status=pending", feature: "orders", keywords: "orders pending confirm fulfil" },
  { id: "approve-payouts", label: "Approve payouts", hint: "Payout requests waiting", route: "/payouts?status=pending", feature: "payouts", keywords: "payouts withdrawals approve pay vendors" },
  { id: "review-products", label: "Review pending products", hint: "New listings to check", route: "/products/full?status=pending", feature: "products", keywords: "products pending review approve listings" },
  { id: "review-applications", label: "Review vendor applications", hint: "People asking to sell", route: "/vendor-applications/full?status=pending", feature: "vendors", keywords: "vendor applications approve sellers" },
  { id: "reply-support", label: "Reply to support messages", hint: "Chats and emails waiting on us", route: "/support-chats/full?status=waiting_on_admin", feature: "support", keywords: "support inbox chats emails reply customers help" },
  { id: "create-voucher", label: "Create voucher", hint: "Opens Vouchers", route: "/vouchers/full", feature: "promotions", keywords: "voucher coupon discount create new promo" },
  { id: "add-product", label: "Add a product", hint: "Opens the product studio", route: "/products/full/new", feature: "products", keywords: "product create new add listing" },
];

type ResultItem = {
  id: string;
  group: string;
  icon: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  mono?: boolean;
  onSelect: () => void;
};

type GroupBlock = {
  label: string;
  items: ResultItem[];
  note?: ReactNode;
};

const GROUP_LABEL: Record<SearchGroupKey, string> = {
  orders: "Orders",
  users: "Users",
  vendors: "Vendors",
  stores: "Stores",
  products: "Products",
};
const GROUP_ICON: Record<SearchGroupKey, LucideIcon> = {
  orders: ShoppingBag,
  users: Users,
  vendors: UserCog,
  stores: StoreIcon,
  products: Package,
};

function describe(record: SearchRecord): { title: string; subtitle: string; meta?: string; route: string; mono?: boolean } {
  switch (record.kind) {
    case "orders": {
      const o = record.item as Order;
      return {
        title: o.orderNumber || o.id,
        subtitle: [o.customerName, o.storeName].filter(Boolean).join(" at "),
        meta: formatCurrency(o.totalAmount),
        route: `/orders/full/${o.id}`,
        mono: true,
      };
    }
    case "users": {
      const u = record.item as AdminUser;
      return {
        title: u.fullName || u.email,
        subtitle: [u.email, u.phone].filter(Boolean).join(", "),
        meta: u.accountStatus === "active" ? undefined : u.accountStatus,
        route: `/users/full/${u.id}`,
      };
    }
    case "vendors": {
      const v = record.item as Vendor;
      return {
        title: v.businessName,
        subtitle: [v.email, v.phoneNumber].filter(Boolean).join(", "),
        meta: v.status === "suspended" ? "Suspended" : undefined,
        route: `/vendors/full/${v.id}`,
      };
    }
    case "stores": {
      const s = record.item as Store;
      return {
        title: s.name,
        subtitle: [s.city, s.region].filter(Boolean).join(", "),
        meta: s.status !== "active" ? String(s.status).replace(/_/g, " ") : undefined,
        route: `/stores/full/${s.id}`,
      };
    }
    case "products": {
      const p = record.item as Product;
      return {
        title: p.name,
        subtitle: [p.storeName, p.category].filter(Boolean).join(", "),
        meta: formatCurrency(p.price),
        route: `/products/full/${p.id}`,
      };
    }
  }
}

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(id);
  }, [ms, value]);
  return debounced;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  // Portalled so it sits above the sidebar, not inside the top bar's layer.
  return createPortal(<PaletteDialog onClose={onClose} />, document.body);
}

function PaletteDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { canAccess, canAccessRoute } = useAdminPermissions();
  const { groups, retry } = useSearchIndex(true);
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query, 120);
  const tokens = useMemo(() => tokenize(debounced), [debounced]);
  const [active, setActive] = useState(0);
  const [recentQueries, setRecentQueries] = useState<string[]>(() => readJson(RECENT_QUERIES_KEY, []));
  const [recentRecords, setRecentRecords] = useState<RecentRecord[]>(() => readJson(RECENT_RECORDS_KEY, []));
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const titleId = useId();

  // Focus in, Escape out, Tab stays inside, focus returns where it was.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusables = [
          ...panelRef.current.querySelectorAll<HTMLElement>("input, button:not([disabled]), [tabindex='0']"),
        ].filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const pageIndex = useMemo(() => {
    const seen = new Set<string>();
    const pages = navGroups.flatMap((group) =>
      group.items
        .filter((item) => canAccessRoute(item.to))
        .filter((item) => {
          const key = `${item.to}|${item.label}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((item) => ({ ...item, groupLabel: group.label })),
    );
    return indexRecords(pages, (p) => p.label, (p) => [p.groupLabel, p.to.replace(/[/-]/g, " ")]);
  }, [canAccessRoute]);

  const actionIndex = useMemo(
    () =>
      indexRecords(
        QUICK_ACTIONS.filter((action) => canAccess(action.feature)),
        (a) => a.label,
        (a) => [a.keywords, a.hint],
      ),
    [canAccess],
  );

  const remember = (entry: RecentRecord) => {
    const next = [entry, ...recentRecords.filter((r) => !(r.kind === entry.kind && r.id === entry.id))].slice(0, 8);
    setRecentRecords(next);
    writeJson(RECENT_RECORDS_KEY, next);
    const q = query.trim();
    if (q.length >= 2) {
      const queries = [q, ...recentQueries.filter((item) => normalize(item) !== normalize(q))].slice(0, 6);
      setRecentQueries(queries);
      writeJson(RECENT_QUERIES_KEY, queries);
    }
  };

  const go = (route: string, entry?: RecentRecord) => {
    if (entry) remember(entry);
    onClose();
    navigate(route);
  };

  const blocks = useMemo<GroupBlock[]>(() => {
    const result: GroupBlock[] = [];
    const t = tokens;

    if (t.length === 0) {
      if (recentQueries.length) {
        result.push({
          label: "Recent searches",
          items: recentQueries.map((q) => ({
            id: `rq:${q}`,
            group: "Recent searches",
            icon: History,
            title: q,
            onSelect: () => {
              setQuery(q);
              inputRef.current?.focus();
            },
          })),
        });
      }
      if (recentRecords.length) {
        result.push({
          label: "Recently opened",
          items: recentRecords
            .filter((r) => canAccessRoute(r.route))
            .map((r) => ({
              id: `rr:${r.kind}:${r.id}`,
              group: "Recently opened",
              icon: r.kind === "page" ? Clock : GROUP_ICON[r.kind],
              title: r.title,
              subtitle: r.subtitle,
              mono: r.kind === "orders",
              onSelect: () => go(r.route, r),
            })),
        });
      }
      result.push({
        label: "Quick actions",
        items: actionIndex.map(({ item: a }) => ({
          id: `qa:${a.id}`,
          group: "Quick actions",
          icon: Zap,
          title: a.label,
          subtitle: a.hint,
          onSelect: () => go(a.route),
        })),
      });
      return result.filter((block) => block.items.length > 0);
    }

    const pages = searchIndexed(pageIndex, t, 6);
    if (pages.items.length) {
      result.push({
        label: "Pages",
        items: pages.items.map((p) => ({
          id: `page:${p.to}:${p.label}`,
          group: "Pages",
          icon: p.icon,
          title: highlight(p.label, t),
          subtitle: p.groupLabel,
          onSelect: () => go(p.to, { kind: "page", id: p.to, title: p.label, subtitle: p.groupLabel, route: p.to }),
        })),
      });
    }

    const actions = searchIndexed(actionIndex, t, 3);
    if (actions.items.length) {
      result.push({
        label: "Quick actions",
        items: actions.items.map((a) => ({
          id: `qa:${a.id}`,
          group: "Quick actions",
          icon: Zap,
          title: highlight(a.label, t),
          subtitle: a.hint,
          onSelect: () => go(a.route),
        })),
      });
    }

    (Object.keys(GROUP_LABEL) as SearchGroupKey[]).forEach((key) => {
      if (!canAccess(GROUP_FEATURE[key])) return;
      const state = groups[key];
      const label = GROUP_LABEL[key];
      if (state.status === "forbidden") return;
      if (state.status === "loading" || state.status === "idle") {
        result.push({ label, items: [], note: <span>Loading {label.toLowerCase()}…</span> });
        return;
      }
      if (state.status === "error") {
        result.push({
          label,
          items: [],
          note: (
            <span>
              {label} did not load.{" "}
              <button
                type="button"
                onClick={() => retry(key)}
                className="font-medium text-accent underline underline-offset-2 hover:text-accentHover"
              >
                Try again
              </button>
            </span>
          ),
        });
        return;
      }
      const found = searchIndexed(state.records, t, PER_GROUP);
      if (found.items.length === 0) return;
      result.push({
        label: found.total > PER_GROUP ? `${label}, top ${PER_GROUP} of ${found.total.toLocaleString()}` : label,
        note: state.truncated ? (
          <span>Searching the newest {RECORD_CAP.toLocaleString()} {label.toLowerCase()} only.</span>
        ) : undefined,
        items: found.items.map((record) => {
          const d = describe(record);
          const id = (record.item as { id: string }).id;
          return {
            id: `${key}:${id}`,
            group: label,
            icon: GROUP_ICON[key],
            title: highlight(d.title, t),
            subtitle: d.subtitle ? highlight(d.subtitle, t) : undefined,
            meta: d.meta,
            mono: d.mono,
            onSelect: () => go(d.route, { kind: key, id, title: d.title, subtitle: d.subtitle, route: d.route }),
          };
        }),
      });
    });

    // The old behaviour, kept: hand the text to a list page's own filter.
    const raw = debounced.trim();
    const filters: Array<{ label: string; route: string; feature: string }> = [
      { label: "Orders", route: `/orders/full?q=${encodeURIComponent(raw)}`, feature: "orders" },
      { label: "Users", route: `/users/full?q=${encodeURIComponent(raw)}`, feature: "users" },
      { label: "Vendors", route: `/vendors/full?q=${encodeURIComponent(raw)}`, feature: "vendors" },
      { label: "Products", route: `/products/full?q=${encodeURIComponent(raw)}`, feature: "products" },
    ].filter((f) => canAccess(f.feature));
    if (filters.length) {
      result.push({
        label: "Filter a list",
        items: filters.map((f) => ({
          id: `filter:${f.label}`,
          group: "Filter a list",
          icon: ListFilter,
          title: (
            <span>
              Show {f.label.toLowerCase()} matching <span className="font-medium">“{raw}”</span>
            </span>
          ),
          onSelect: () => go(f.route),
        })),
      });
    }
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actionIndex, canAccess, canAccessRoute, debounced, groups, pageIndex, recentQueries, recentRecords, tokens]);

  const flat = useMemo(() => blocks.flatMap((block) => block.items), [blocks]);
  const hasRecordMatches = blocks.some(
    (block) => block.items.length > 0 && block.label !== "Filter a list",
  );
  const stillLoading = (Object.keys(GROUP_LABEL) as SearchGroupKey[]).some(
    (key) => canAccess(GROUP_FEATURE[key]) && (groups[key].status === "loading" || groups[key].status === "idle"),
  );

  useEffect(() => setActive(0), [debounced]);
  useEffect(() => {
    if (active >= flat.length) setActive(Math.max(0, flat.length - 1));
  }, [active, flat.length]);
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onInputKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (flat.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % flat.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i - 1 + flat.length) % flat.length);
    } else if (event.key === "Home" && event.ctrlKey) {
      setActive(0);
    } else if (event.key === "End" && event.ctrlKey) {
      setActive(flat.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      flat[active]?.onSelect();
    }
  };

  let runningIndex = -1;
  const activeId = flat[active] ? `${listboxId}-${active}` : undefined;

  return (
    <div
      className="fixed inset-0 z-[60] flex animate-fade-in justify-center bg-ink/45 sm:items-start sm:px-4 sm:pt-[12vh]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-full animate-sheet-in flex-col bg-surface shadow-overlay sm:h-auto sm:max-h-[min(600px,76vh)] sm:max-w-[640px] sm:rounded-panel"
      >
        <h2 id={titleId} className="sr-only">
          Search ODOS admin
        </h2>
        <div className="flex items-center gap-3 border-b border-lineSoft px-4">
          <Search className="size-[18px] shrink-0 text-textMuted" strokeWidth={1.75} aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKey}
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-label="Search pages, orders, users, vendors, stores and products"
            placeholder="Search orders, people, stores, products or pages"
            autoComplete="off"
            spellCheck={false}
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-textSubtle"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="h-8 shrink-0 rounded-control px-2 text-[13px] text-textMuted hover:bg-navHover hover:text-ink max-sm:h-10"
            >
              Clear
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="h-10 shrink-0 rounded-control px-2 text-[13.5px] font-medium text-ink2 hover:bg-navHover sm:hidden"
          >
            Cancel
          </button>
          <kbd className="hidden shrink-0 rounded-md border border-line bg-surfaceMuted px-1.5 text-xs leading-[18px] text-textMuted sm:block">
            Esc
          </kbd>
        </div>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1.5">
          {/* Said first, above the "Filter a list" fallbacks, so it is clear the
              search ran. */}
          {tokens.length > 0 && !hasRecordMatches ? (
            <div className="px-4 pb-1 pt-3" role="status">
              <p className="text-[14px] font-medium text-ink">
                {stillLoading ? `No matches yet for “${debounced.trim()}”` : `No matches for “${debounced.trim()}”`}
              </p>
              <p className="mt-0.5 max-w-[52ch] text-[13px] text-textMuted">
                {stillLoading
                  ? "Still loading some records. You can also filter a list below."
                  : "Try an order number like ORD-1042, a name, an email or phone number, or filter a list below."}
              </p>
            </div>
          ) : null}
          <div id={listboxId} role="listbox" aria-label="Results">
            {blocks.map((block) => (
              <div key={block.label} role="group" aria-label={block.label} className="py-1">
                <div className="flex items-baseline justify-between gap-3 px-4 pb-1 pt-2">
                  <p className="text-[12.5px] font-medium text-textMuted">{block.label}</p>
                  {block.note && block.items.length > 0 ? (
                    <p className="truncate text-[12px] text-textMuted">{block.note}</p>
                  ) : null}
                </div>
                {block.items.length === 0 && block.note ? (
                  <p className="px-4 py-1.5 text-[13px] text-textMuted">{block.note}</p>
                ) : null}
                {block.items.map((item) => {
                  runningIndex += 1;
                  const index = runningIndex;
                  const selected = index === active;
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.id}
                      id={`${listboxId}-${index}`}
                      data-index={index}
                      role="option"
                      aria-selected={selected}
                      onMouseMove={() => setActive(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => item.onSelect()}
                      className={clsx(
                        "mx-1.5 flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2.5 py-2 sm:min-h-10",
                        selected ? "bg-navSelected" : "",
                      )}
                    >
                      <Icon
                        className={clsx("size-4 shrink-0", selected ? "text-ink" : "text-textMuted")}
                        strokeWidth={1.75}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={clsx(
                            "truncate text-[14px] leading-5 text-ink",
                            item.mono && "font-mono text-[13px]",
                          )}
                        >
                          {item.title}
                        </p>
                        {item.subtitle ? (
                          <p className="truncate text-[12.5px] leading-[18px] text-textMuted">{item.subtitle}</p>
                        ) : null}
                      </div>
                      {item.meta ? (
                        <span className="shrink-0 text-[13px] tabular-nums text-ink2 first-letter:uppercase">
                          {item.meta}
                        </span>
                      ) : null}
                      <CornerDownLeft
                        className={clsx("size-3.5 shrink-0 text-textMuted", selected ? "visible" : "invisible")}
                        aria-hidden
                      />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

        </div>

        <div className="hidden items-center gap-4 border-t border-lineSoft px-4 py-2 text-[12.5px] text-textMuted sm:flex">
          <span>
            <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to move
          </span>
          <span>
            <kbd className="font-sans">Enter</kbd> to open
          </span>
          <span className="ml-auto">
            {stillLoading ? "Loading records…" : "Searches what you have access to"}
          </span>
        </div>
      </div>
    </div>
  );
}

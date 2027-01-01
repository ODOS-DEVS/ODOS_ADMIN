import type { DashboardStats, NotificationItem } from "@/types";

/**
 * How the alert centre turns numbers the admin app already loads into a short,
 * ranked list of work.
 *
 * Everything here is derived from three sources and nothing else:
 *  - `/admin/dashboard` stats (the same counts the sidebar badges show),
 *  - the newest rows of each queue's list endpoint (for ages and totals),
 *  - `/admin/notifications` (platform notification events).
 *
 * The list endpoints only take limit/offset and return newest first, so the
 * age of the *oldest* waiting item is only exact when every waiting item was
 * found within the rows we scanned. When it was not, the age is reported as
 * "at least" and is still a true lower bound.
 */

export type AlertPriority = "urgent" | "attention" | "info";

export type AlertTaskKey =
  | "orders"
  | "payouts"
  | "vendorApplications"
  | "products"
  | "returns"
  | "support"
  | "lowStock";

export type AlertTask = {
  key: AlertTaskKey;
  priority: AlertPriority;
  count: number;
  /** One plain sentence: "11 orders waiting to be fulfilled". */
  title: string;
  /** Second line with the specific reason, when there is one. */
  detail?: string;
  /** What the urgent banner says, when this task is urgent. */
  bannerText?: string;
  route: string;
  cta: string;
  /** Feature gate used by `useAdminPermissions().canAccess`. */
  feature: string;
  /** Label used in "3 new …" toasts. */
  noun: [singular: string, plural: string];
};

/** Ages and totals gathered from each queue's newest rows. */
export type QueueScan = {
  /** ISO timestamps of the waiting items that matter for the threshold. */
  oldestAt?: string | null;
  /** Number of items that matched the threshold status within the scan. */
  matched: number;
  /** True when every waiting item was inside the scanned rows. */
  complete: boolean;
  /** Sum of amounts, for payouts. */
  amountTotal?: number;
  /** Extra count, e.g. orders not yet confirmed among those to fulfil. */
  subsetCount?: number;
  subsetOldestAt?: string | null;
  /** Dates of the subset items found, to count how many are past a threshold. */
  subsetDates?: string[];
};

export type QueueScans = Partial<Record<AlertTaskKey, QueueScan>>;

/** Money to the pesewa, as on the payouts screen. */
function formatCedisExact(value: number) {
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency: "GHS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/* Thresholds — the only numbers in here that are a product decision. */
export const URGENT_ORDER_UNCONFIRMED_MS = 2 * 60 * 60 * 1000; // 2 hours
export const URGENT_PAYOUT_WAIT_MS = 24 * 60 * 60 * 1000; // 1 day
export const URGENT_SUPPORT_WAIT_MS = 60 * 60 * 1000; // 1 hour
export const URGENT_RETURN_WAIT_MS = 48 * 60 * 60 * 1000; // 2 days
/** A queue that grows by this many and by half again between two polls. */
export const SPIKE_MIN_DELTA = 5;
export const SPIKE_MIN_RATIO = 0.5;

const priorityRank: Record<AlertPriority, number> = { urgent: 0, attention: 1, info: 2 };

export function comparePriority(a: { priority: AlertPriority }, b: { priority: AlertPriority }) {
  return priorityRank[a.priority] - priorityRank[b.priority];
}

export function plural(count: number, singular: string, pluralForm: string) {
  return `${count.toLocaleString()} ${count === 1 ? singular : pluralForm}`;
}

/** "35 minutes", "4 hours", "2 days". */
export function formatDuration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return plural(minutes, "minute", "minutes");
  const hours = Math.round(minutes / 60);
  if (hours < 48) return plural(hours, "hour", "hours");
  return plural(Math.round(hours / 24), "day", "days");
}

function ageOf(iso: string | null | undefined, now: number) {
  if (!iso) return null;
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return null;
  return Math.max(0, now - at);
}

/** How many of the scanned subset items are older than `thresholdMs`. */
function countOlderThan(scan: QueueScan | undefined, thresholdMs: number, now: number) {
  return (scan?.subsetDates ?? []).filter((iso) => {
    const age = ageOf(iso, now);
    return age != null && age > thresholdMs;
  }).length;
}

function oldestPhrase(scan: QueueScan | undefined, ageMs: number | null) {
  if (ageMs == null || !scan) return "";
  return `oldest ${scan.complete ? "" : "at least "}${formatDuration(ageMs)}`;
}

export type DeriveInput = {
  stats: DashboardStats;
  scans: QueueScans;
  canAccess: (feature: string) => boolean;
  prefs: { orderAlerts: boolean; vendorAlerts: boolean };
  /** Keys whose count jumped sharply in the last polls. */
  spikes: Partial<Record<AlertTaskKey, { from: number }>>;
  now?: number;
};

export function deriveTasks({ stats, scans, canAccess, prefs, spikes, now = Date.now() }: DeriveInput) {
  const tasks: AlertTask[] = [];

  // Orders to fulfil: the backend counts vendor_status pending, confirmed,
  // processing and ready. Urgent when one has sat unconfirmed for 2 hours.
  if (prefs.orderAlerts && canAccess("orders") && stats.pendingOrders > 0) {
    const scan = scans.orders;
    const unconfirmed = scan?.subsetCount ?? 0;
    const unconfirmedAge = ageOf(scan?.subsetOldestAt, now);
    const urgent = unconfirmedAge != null && unconfirmedAge > URGENT_ORDER_UNCONFIRMED_MS;
    const oldest = oldestPhrase(scan, unconfirmedAge);
    const detail =
      unconfirmed > 0
        ? `${unconfirmed.toLocaleString()} not confirmed yet${oldest ? `, ${oldest}` : ""}`
        : undefined;
    tasks.push({
      key: "orders",
      priority: urgent ? "urgent" : "attention",
      count: stats.pendingOrders,
      title: `${plural(stats.pendingOrders, "order", "orders")} waiting to be fulfilled`,
      detail,
      bannerText: urgent
        ? `${plural(Math.max(1, countOlderThan(scan, URGENT_ORDER_UNCONFIRMED_MS, now)), "order has", "orders have")} not been confirmed for more than 2 hours.`
        : undefined,
      route: unconfirmed > 0 ? "/orders/full?status=pending" : "/orders/full",
      cta: unconfirmed > 0 ? "Confirm orders" : "Open orders",
      feature: "orders",
      noun: ["order", "orders"],
    });
  }

  // Payouts: pending + approved requests. Urgent when a pending one has
  // waited more than a day.
  if (prefs.vendorAlerts && canAccess("payouts") && stats.pendingWithdrawals > 0) {
    const scan = scans.payouts;
    const age = ageOf(scan?.subsetOldestAt ?? scan?.oldestAt, now);
    const urgent = age != null && age > URGENT_PAYOUT_WAIT_MS && (scan?.subsetCount ?? 0) > 0;
    const amount =
      scan?.amountTotal != null && scan.amountTotal > 0
        ? `, ${formatCedisExact(scan.amountTotal)}${scan.complete ? "" : " or more"} in total`
        : "";
    tasks.push({
      key: "payouts",
      priority: urgent ? "urgent" : "attention",
      count: stats.pendingWithdrawals,
      title: `${plural(stats.pendingWithdrawals, "payout request", "payout requests")} to approve${amount}`,
      detail: age != null ? `Oldest has waited ${scan?.complete ? "" : "at least "}${formatDuration(age)}` : undefined,
      bannerText: urgent
        ? `${plural(Math.max(1, countOlderThan(scan, URGENT_PAYOUT_WAIT_MS, now)), "payout request has", "payout requests have")} waited more than a day.`
        : undefined,
      route: "/payouts?status=pending",
      cta: "Review payouts",
      feature: "payouts",
      noun: ["payout request", "payout requests"],
    });
  }

  // Support: threads waiting on an admin reply. Urgent after an hour.
  if (canAccess("support") && stats.supportWaitingOnAdmin > 0) {
    const scan = scans.support;
    const age = ageOf(scan?.oldestAt, now);
    const urgent = age != null && age > URGENT_SUPPORT_WAIT_MS;
    tasks.push({
      key: "support",
      priority: urgent ? "urgent" : "attention",
      count: stats.supportWaitingOnAdmin,
      title: `${plural(stats.supportWaitingOnAdmin, "support message", "support messages")} waiting for a reply`,
      detail: age != null ? `Longest wait ${formatDuration(age)}` : undefined,
      bannerText: urgent
        ? `${plural(Math.max(1, countOlderThan(scan, URGENT_SUPPORT_WAIT_MS, now)), "customer has", "customers have")} waited more than an hour for support.`
        : undefined,
      route: "/support-chats/full?status=waiting_on_admin",
      cta: "Reply",
      feature: "support",
      noun: ["support message", "support messages"],
    });
  }

  // Returns: requested, under review or approved. Urgent when a request has
  // had no decision for 2 days.
  if (canAccess("returns") && stats.openReturnRequests > 0) {
    const scan = scans.returns;
    const age = ageOf(scan?.subsetOldestAt, now);
    const undecided = scan?.subsetCount ?? 0;
    const urgent = age != null && age > URGENT_RETURN_WAIT_MS && undecided > 0;
    tasks.push({
      key: "returns",
      priority: urgent ? "urgent" : "attention",
      count: stats.openReturnRequests,
      title: `${plural(stats.openReturnRequests, "return request", "return requests")} open`,
      detail:
        undecided > 0
          ? `${undecided.toLocaleString()} still need a decision${age != null ? `, ${oldestPhrase(scan, age)}` : ""}`
          : undefined,
      bannerText: urgent
        ? `${plural(Math.max(1, countOlderThan(scan, URGENT_RETURN_WAIT_MS, now)), "return request has", "return requests have")} waited more than 2 days for a decision.`
        : undefined,
      route: undecided > 0 ? "/returns/full?status=requested" : "/returns/full",
      cta: "Decide returns",
      feature: "returns",
      noun: ["return request", "return requests"],
    });
  }

  if (prefs.vendorAlerts && canAccess("vendors") && stats.pendingVendorApplications > 0) {
    const scan = scans.vendorApplications;
    const age = ageOf(scan?.oldestAt, now);
    tasks.push({
      key: "vendorApplications",
      priority: "attention",
      count: stats.pendingVendorApplications,
      title: `${plural(stats.pendingVendorApplications, "vendor application", "vendor applications")} to review`,
      detail: age != null ? `Oldest submitted ${formatDuration(age)} ago` : undefined,
      route: "/vendor-applications/full?status=pending",
      cta: "Review applications",
      feature: "vendors",
      noun: ["vendor application", "vendor applications"],
    });
  }

  if (canAccess("products") && stats.pendingProducts > 0) {
    const scan = scans.products;
    const age = ageOf(scan?.oldestAt, now);
    tasks.push({
      key: "products",
      priority: "attention",
      count: stats.pendingProducts,
      title: `${plural(stats.pendingProducts, "product", "products")} waiting for review`,
      detail: age != null ? `Oldest listed ${formatDuration(age)} ago` : undefined,
      route: "/products/full?status=pending",
      cta: "Review products",
      feature: "products",
      noun: ["product to review", "products to review"],
    });
  }

  if (canAccess("products") && stats.lowStockProducts > 0) {
    tasks.push({
      key: "lowStock",
      priority: "info",
      count: stats.lowStockProducts,
      title: `${plural(stats.lowStockProducts, "product is", "products are")} nearly out of stock`,
      detail: "Live listings with only a few units left",
      route: "/products/full?stock=low",
      cta: "See low stock",
      feature: "products",
      noun: ["low-stock product", "low-stock products"],
    });
  }

  // A queue that jumped sharply since the last poll is urgent for a while,
  // whatever its age.
  for (const task of tasks) {
    const spike = spikes[task.key];
    if (spike && task.priority !== "urgent") {
      task.priority = "urgent";
      task.detail = `Up from ${spike.from.toLocaleString()} a few minutes ago${task.detail ? `. ${task.detail}` : ""}`;
      task.bannerText = `${task.title.charAt(0).toUpperCase()}${task.title.slice(1)}, up from ${spike.from.toLocaleString()} a few minutes ago.`;
    }
  }

  return tasks.sort(comparePriority);
}

/* ---------- Notifications ---------- */

export type NotificationCategory = "order" | "payout" | "vendor" | "user" | "store" | "system";

const PAYOUT_PATTERN = /\b(payout|withdraw(al)?s?|transfer|wallet)\b/i;

export function categorizeNotification(item: NotificationItem): NotificationCategory {
  if (PAYOUT_PATTERN.test(`${item.title} ${item.message}`)) return "payout";
  return item.type;
}

/**
 * Bell filter (the bell's Updates tab, its unread dot and count, and arrival
 * toasts only — /notifications/full still lists everything).
 *
 * /admin/notifications returns every notification the platform sent, including
 * ones addressed to a single shopper or vendor about their own account. In the
 * admin's bell those read as if written to the admin and keep the unread dot on
 * for nothing. Rule: leave out
 *   1. anything of type "user" (account lifecycle), and
 *   2. any message written to its recipient about their own account, email,
 *      password, profile or booking ("Your account is ready", "Email verified",
 *      "Password changed", "Booking accepted/confirmed", "Pay to lock in…"), and
 *   3. chat messages delivered to a user ("Message from …", "Reply from …");
 *      support threads waiting on an admin already arrive as a To do task, and
 *   4. delivery news the API marks as written to a shopper, shop or rider
 *      ("Your rider has arrived"); staff get their own alert when needed.
 * Everything else (orders, payouts, vendors, stores, system) stays.
 */
const RECIPIENT_FACING_PATTERN =
  /\b(your (account|password|email|profile|booking|phone)|email verified|password (changed|updated|reset)|account is ready|booking (accepted|confirmed|declined)|pay to lock)|^(message|reply) from /i;

/** Titles that matter to an admin even when written to a user: account
 *  enforcement and cancelled bookings (a possible dispute). Checked first. */
const ADMIN_RELEVANT_TITLE = /\b(suspended|locked|blocked|banned|booking (was )?cancelled|cancelled (a |your )?booking)\b/i;

export function isAdminFacingUpdate(item: NotificationItem): boolean {
  if (ADMIN_RELEVANT_TITLE.test(item.title)) return true;
  if (item.type === "user" || item.forSomeoneElse) return false;
  return !RECIPIENT_FACING_PATTERN.test(`${item.title} ${item.message}`);
}

/** Who an update concerns, for the meta line under it. */
export function audienceForNotification(item: NotificationItem): string {
  switch (categorizeNotification(item)) {
    case "order":
      return "About an order";
    case "payout":
      return "About a payout";
    case "vendor":
      return "About a vendor";
    case "store":
      return "About a store";
    case "user":
      return "Sent to a customer";
    default:
      return "Platform";
  }
}

export const NOTIFICATION_CATEGORY_LABEL: Record<NotificationCategory, string> = {
  order: "Order",
  payout: "Payout",
  vendor: "Vendor",
  user: "User",
  store: "Store",
  system: "System",
};

/**
 * Where a notification should take the admin. Only routes that exist; an order
 * number in the text opens the orders list filtered to it.
 */
export function routeForNotification(item: NotificationItem): string | null {
  if (item.routeType === "rider_alert") return "/delivery/alerts";
  if (item.routeType === "admin_rider_payout") return "/delivery/payouts";
  const text = `${item.title} ${item.message}`;
  const orderNumber = text.match(/\bORD-[A-Z0-9-]+\b/i)?.[0];
  if (orderNumber) return `/orders/full?q=${encodeURIComponent(orderNumber)}`;
  if (/\bBKG-[A-Z0-9]+\b/i.test(text)) return "/services/full";
  const category = categorizeNotification(item);
  switch (category) {
    case "payout":
      return "/payouts";
    case "order":
      return "/orders/full";
    case "vendor":
      return /application/i.test(text) ? "/vendor-applications/full" : "/vendors/full";
    case "store":
      return "/stores/full";
    case "user":
      return "/users/full";
    default:
      return /\breturn\b/i.test(text)
        ? "/returns/full"
        : /\breview\b/i.test(text)
          ? "/reviews/full"
          : null;
  }
}

export type DayGroup<T> = { label: string; items: T[] };

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Today / Yesterday / Earlier, keeping the input order inside each group. */
export function groupByDay<T>(items: T[], getDate: (item: T) => string, now = new Date()): DayGroup<T>[] {
  const today = startOfDay(now);
  const yesterday = today - 24 * 60 * 60 * 1000;
  const groups: DayGroup<T>[] = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Earlier", items: [] },
  ];
  for (const item of items) {
    const at = new Date(getDate(item)).getTime();
    if (at >= today) groups[0].items.push(item);
    else if (at >= yesterday) groups[1].items.push(item);
    else groups[2].items.push(item);
  }
  return groups.filter((group) => group.items.length > 0);
}

/** Calendar-day groups for long lists: Today, Yesterday, then "Mon 14 Dec". */
export function groupByCalendarDay<T>(items: T[], getDate: (item: T) => string, now = new Date()) {
  const today = startOfDay(now);
  const yesterday = today - 24 * 60 * 60 * 1000;
  const groups = new Map<number, DayGroup<T>>();
  const sameYear = (d: Date) => d.getFullYear() === now.getFullYear();
  for (const item of items) {
    const date = new Date(getDate(item));
    const key = startOfDay(date);
    if (!groups.has(key)) {
      const label =
        key === today
          ? "Today"
          : key === yesterday
            ? "Yesterday"
            : new Intl.DateTimeFormat("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
                ...(sameYear(date) ? {} : { year: "numeric" }),
              }).format(date);
      groups.set(key, { label, items: [] });
    }
    groups.get(key)!.items.push(item);
  }
  return [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([, group]) => group);
}

/** "now", "4 min", "3 h", "Yesterday 14:20", "12 Dec". Compact, for list rows. */
export function formatRelativeShort(iso: string, now = Date.now()) {
  const at = new Date(iso);
  const diff = now - at.getTime();
  if (Number.isNaN(diff)) return "";
  if (diff < 60_000) return "now";
  if (diff < 60 * 60_000) return `${Math.round(diff / 60_000)} min ago`;
  const todayStart = startOfDay(new Date(now));
  if (at.getTime() >= todayStart) return `${Math.round(diff / (60 * 60_000))} h ago`;
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(at);
  if (at.getTime() >= todayStart - 24 * 60 * 60_000) return `Yesterday ${time}`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(at);
}

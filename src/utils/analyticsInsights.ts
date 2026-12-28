import type { AdminPaymentTransaction, AdminVendorWithdrawalRequest, Order } from "@/types";

/**
 * Plain derivations over the raw order / payment / payout lists, for the
 * dashboard and analytics pages. Every function here counts real rows; none
 * of them estimates. Where a definition is a judgement call (what "healthy"
 * means) the thresholds live next to the plain-language definition that the
 * UI shows in its (i) tip, so the two cannot drift apart.
 *
 * Days are local calendar days. ODOS runs in Ghana (UTC+0, no DST), so local
 * days and the server's UTC buckets coincide for the people using this.
 */

/**
 * Orders that count as a sale. Same list as the backend's
 * SALES_ORDER_STATUSES, so "confirmed sales" here agrees with the sales chart
 * and with what vendors see on their own dashboard.
 */
export const SALE_STATUSES = new Set([
  "confirmed",
  "processing",
  "ready",
  "out_for_delivery",
  "delivered",
]);

/** Payment states where the customer's money actually arrived. */
const MONEY_RECEIVED = new Set(["paid", "refunded", "partially_refunded"]);

export const isSale = (order: Order) => SALE_STATUSES.has(order.status);
export const isPaidOrder = (order: Order) => MONEY_RECEIVED.has(String(order.paymentStatus));

const DAY_MS = 86_400_000;

export function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
}

export function isoDay(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function within(value: string, from: Date, to: Date) {
  const time = new Date(value).getTime();
  return time >= from.getTime() && time < to.getTime();
}

/* ------------------------------------------------------------------------ */
/* Period windows                                                            */
/* ------------------------------------------------------------------------ */

export type Period = { from: Date; to: Date; days: number };

/**
 * The last `days` calendar days including today, and the same number of days
 * immediately before. "Today" runs to now, so the current window is partial
 * by however much of today is left; the previous window is complete. The
 * comparison is therefore slightly in the previous period's favour, never
 * flattering, which is the safe direction for an operator.
 */
export function periodPair(days: number, now = new Date()) {
  const end = now;
  const currentFrom = startOfDay(addDays(now, -(days - 1)));
  const previousFrom = startOfDay(addDays(currentFrom, -days));
  return {
    current: { from: currentFrom, to: end, days } satisfies Period,
    previous: { from: previousFrom, to: currentFrom, days } satisfies Period,
  };
}

export type OrderTotals = {
  placed: number;
  placedValue: number;
  paid: number;
  paidValue: number;
  sales: number;
  salesValue: number;
  cancelled: number;
  refunded: number;
};

export function totalsFor(orders: Order[], from: Date, to: Date): OrderTotals {
  const totals: OrderTotals = {
    placed: 0,
    placedValue: 0,
    paid: 0,
    paidValue: 0,
    sales: 0,
    salesValue: 0,
    cancelled: 0,
    refunded: 0,
  };
  for (const order of orders) {
    if (!within(order.createdAt, from, to)) continue;
    totals.placed += 1;
    totals.placedValue += order.totalAmount;
    if (isPaidOrder(order)) {
      totals.paid += 1;
      totals.paidValue += order.totalAmount;
    }
    if (isSale(order)) {
      totals.sales += 1;
      totals.salesValue += order.totalAmount;
    }
    if (order.status === "cancelled") totals.cancelled += 1;
    if (order.paymentStatus === "refunded" || order.paymentStatus === "partially_refunded") {
      totals.refunded += 1;
    }
  }
  return totals;
}

/**
 * Percentage change, or null when there is nothing to compare against. A
 * jump from 0 to 5 is not "+∞%" and must not be shown as a percentage.
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

/* ------------------------------------------------------------------------ */
/* Today at a glance                                                         */
/* ------------------------------------------------------------------------ */

export type SameTimeComparison = {
  today: OrderTotals;
  yesterday: OrderTotals;
  lastWeek: OrderTotals;
  /** The clock time "so far" refers to, e.g. 14:05. */
  asOf: Date;
};

/** Today until now, against yesterday and the same weekday last week up to the same clock time. */
export function compareSameTime(orders: Order[], now = new Date()): SameTimeComparison {
  const todayStart = startOfDay(now);
  return {
    today: totalsFor(orders, todayStart, now),
    yesterday: totalsFor(orders, addDays(todayStart, -1), addDays(now, -1)),
    lastWeek: totalsFor(orders, addDays(todayStart, -7), addDays(now, -7)),
    asOf: now,
  };
}

/* ------------------------------------------------------------------------ */
/* Daily series                                                              */
/* ------------------------------------------------------------------------ */

export type DailyPoint = {
  date: string;
  /** Confirmed sales value that day. */
  sales: number;
  /** Orders placed that day, whatever happened to them. */
  orders: number;
  /** Confirmed sales value on the matching day of the previous period. */
  previousSales: number;
  previousOrders: number;
  previousDate: string;
};

/** One point per day of the current period, zero-filled, with the matching previous-period day beside it. */
export function dailySeries(orders: Order[], days: number, now = new Date()): DailyPoint[] {
  const { current, previous } = periodPair(days, now);
  const byDay = new Map<string, { sales: number; orders: number }>();
  for (const order of orders) {
    const created = new Date(order.createdAt);
    if (created < previous.from || created > current.to) continue;
    const key = isoDay(created);
    const bucket = byDay.get(key) ?? { sales: 0, orders: 0 };
    bucket.orders += 1;
    if (isSale(order)) bucket.sales += order.totalAmount;
    byDay.set(key, bucket);
  }
  const points: DailyPoint[] = [];
  for (let index = 0; index < days; index += 1) {
    const day = addDays(current.from, index);
    const previousDay = addDays(previous.from, index);
    const key = isoDay(day);
    const previousKey = isoDay(previousDay);
    points.push({
      date: key,
      sales: round2(byDay.get(key)?.sales ?? 0),
      orders: byDay.get(key)?.orders ?? 0,
      previousSales: round2(byDay.get(previousKey)?.sales ?? 0),
      previousOrders: byDay.get(previousKey)?.orders ?? 0,
      previousDate: previousKey,
    });
  }
  return points;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

/* ------------------------------------------------------------------------ */
/* Busy times                                                                */
/* ------------------------------------------------------------------------ */

export const WEEKDAYS_MON_FIRST = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Orders placed per weekday (Monday first) × hour of day. */
export function hourByWeekday(orders: Order[], from: Date, to: Date) {
  const grid = WEEKDAYS_MON_FIRST.map(() => Array.from({ length: 24 }, () => 0));
  let total = 0;
  for (const order of orders) {
    if (!within(order.createdAt, from, to)) continue;
    const created = new Date(order.createdAt);
    const weekday = (created.getDay() + 6) % 7;
    grid[weekday][created.getHours()] += 1;
    total += 1;
  }
  return { grid, total };
}

/** The busiest hour and weekday, for the heading sentence. */
export function busiestSlots(grid: number[][]) {
  const byHour = Array.from({ length: 24 }, (_, hour) => grid.reduce((sum, row) => sum + row[hour], 0));
  const byDay = grid.map((row) => row.reduce((sum, value) => sum + value, 0));
  const total = byDay.reduce((sum, value) => sum + value, 0);
  const peakHour = byHour.indexOf(Math.max(...byHour));
  const peakDay = byDay.indexOf(Math.max(...byDay));
  const weekendShare = total > 0 ? (byDay[5] + byDay[6]) / total : 0;
  return { byHour, byDay, total, peakHour, peakDay, weekendShare };
}

export function hourLabel(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

/* ------------------------------------------------------------------------ */
/* Funnel                                                                    */
/* ------------------------------------------------------------------------ */

export type FunnelStage = { key: string; label: string; count: number; definition: string };

/**
 * How far each order placed in the window has got, from its current status.
 * Statuses move forward only, so an order that is "out for delivery" has also
 * been paid and confirmed. Cancelled orders stop at "placed" (or "paid" if
 * money arrived) and are reported beside the funnel.
 */
export function orderFunnel(orders: Order[], from: Date, to: Date) {
  const inWindow = orders.filter((order) => within(order.createdAt, from, to));
  const reached = (statuses: string[]) =>
    inWindow.filter((order) => statuses.includes(order.status)).length;
  const stages: FunnelStage[] = [
    {
      key: "placed",
      label: "Placed",
      count: inWindow.length,
      definition: "Every checkout that created an order, paid or not.",
    },
    {
      key: "paid",
      label: "Paid",
      count: inWindow.filter(isPaidOrder).length,
      definition: "The customer's payment arrived (including orders refunded later).",
    },
    {
      key: "confirmed",
      label: "Accepted by store",
      count: reached(["confirmed", "processing", "ready", "out_for_delivery", "delivered"]),
      definition: "The store confirmed it can fulfil the order.",
    },
    {
      key: "dispatched",
      label: "Out for delivery",
      count: reached(["out_for_delivery", "delivered"]),
      definition: "Handed to the vendor's own rider.",
    },
    {
      key: "delivered",
      label: "Delivered",
      count: reached(["delivered"]),
      definition: "Marked delivered to the customer.",
    },
  ];
  return {
    stages,
    cancelled: inWindow.filter((order) => order.status === "cancelled").length,
  };
}

/* ------------------------------------------------------------------------ */
/* Stores                                                                    */
/* ------------------------------------------------------------------------ */

/** Orders and value per store name from the order list (an order's lead store). */
export function storesFromOrders(orders: Order[], from: Date, to: Date) {
  const byStore = new Map<string, { store: string; orders: number; sales: number; salesValue: number; placedValue: number }>();
  for (const order of orders) {
    if (!within(order.createdAt, from, to)) continue;
    const entry = byStore.get(order.storeName) ?? {
      store: order.storeName,
      orders: 0,
      sales: 0,
      salesValue: 0,
      placedValue: 0,
    };
    entry.orders += 1;
    entry.placedValue += order.totalAmount;
    if (isSale(order)) {
      entry.sales += 1;
      entry.salesValue += order.totalAmount;
    }
    byStore.set(order.storeName, entry);
  }
  return [...byStore.values()].sort((a, b) => b.placedValue - a.placedValue);
}

/* ------------------------------------------------------------------------ */
/* Payments and customers                                                    */
/* ------------------------------------------------------------------------ */

const PAYMENT_SUCCESS = new Set(["paid", "refunded", "partially_refunded", "success", "successful"]);
// "expired": the attempt was closed when the order's payment window ran out (D13).
const PAYMENT_FAILED = new Set(["failed", "abandoned", "declined", "reversed", "expired"]);

export function paymentOutcomes(payments: AdminPaymentTransaction[], from: Date, to: Date) {
  const counts = new Map<string, { count: number; amount: number }>();
  let succeeded = 0;
  let failed = 0;
  let total = 0;
  for (const payment of payments) {
    if (!within(payment.createdAt, from, to)) continue;
    total += 1;
    const status = payment.status.toLowerCase();
    const entry = counts.get(status) ?? { count: 0, amount: 0 };
    entry.count += 1;
    entry.amount += payment.amount;
    counts.set(status, entry);
    if (PAYMENT_SUCCESS.has(status)) succeeded += 1;
    if (PAYMENT_FAILED.has(status)) failed += 1;
  }
  const resolved = succeeded + failed;
  return {
    total,
    succeeded,
    failed,
    /** Failures over attempts that reached an outcome. Pending attempts are left out. */
    failureRate: resolved > 0 ? failed / resolved : null,
    byStatus: [...counts.entries()]
      .map(([status, value]) => ({ status, ...value }))
      .sort((a, b) => b.count - a.count),
  };
}

/**
 * Paying customers in a window, split by whether they had paid before it.
 *
 * Needs payments older than the window to know who is returning; `history`
 * should therefore reach back as far as possible. When it was truncated the
 * caller must say "returning" is a lower bound.
 */
export function newVsReturning(history: AdminPaymentTransaction[], from: Date, to: Date) {
  const firstPaid = new Map<string, number>();
  const inWindow = new Set<string>();
  for (const payment of history) {
    if (!PAYMENT_SUCCESS.has(payment.status.toLowerCase())) continue;
    const time = new Date(payment.paidAt ?? payment.createdAt).getTime();
    const known = firstPaid.get(payment.userId);
    if (known === undefined || time < known) firstPaid.set(payment.userId, time);
    if (time >= from.getTime() && time < to.getTime()) inWindow.add(payment.userId);
  }
  let fresh = 0;
  let returning = 0;
  for (const userId of inWindow) {
    if ((firstPaid.get(userId) ?? 0) >= from.getTime()) fresh += 1;
    else returning += 1;
  }
  return { customers: inWindow.size, fresh, returning };
}

/* ------------------------------------------------------------------------ */
/* Health                                                                    */
/* ------------------------------------------------------------------------ */

export type HealthLevel = "good" | "watch" | "act" | "none";

export function levelFor(value: number | null, watchAt: number, actAt: number): HealthLevel {
  if (value === null || Number.isNaN(value)) return "none";
  if (value >= actAt) return "act";
  if (value >= watchAt) return "watch";
  return "good";
}

/** Oldest withdrawal still waiting for a decision or for the transfer. */
export function payoutBacklog(requests: AdminVendorWithdrawalRequest[], now = new Date()) {
  const waiting = requests.filter((request) => ["pending", "approved", "processing"].includes(request.status));
  const oldest = waiting.reduce<number | null>((min, request) => {
    const time = new Date(request.createdAt).getTime();
    return min === null || time < min ? time : min;
  }, null);
  return {
    count: waiting.length,
    amount: waiting.reduce((sum, request) => sum + request.amount, 0),
    oldestHours: oldest === null ? null : (now.getTime() - oldest) / 3_600_000,
  };
}

/** Checkouts that were never paid and are old enough that they won't be. */
export function unpaidCheckouts(orders: Order[], from: Date, to: Date, now = new Date()) {
  let stale = 0;
  let placed = 0;
  for (const order of orders) {
    if (!within(order.createdAt, from, to)) continue;
    placed += 1;
    const age = now.getTime() - new Date(order.createdAt).getTime();
    const status = String(order.paymentStatus);
    const neverPaid = !MONEY_RECEIVED.has(status);
    if (neverPaid && (status !== "pending" || age > 2 * 3_600_000)) stale += 1;
  }
  return { stale, placed, rate: placed > 0 ? stale / placed : null };
}

export function formatAge(hours: number) {
  if (hours < 1) return "under an hour";
  if (hours < 48) {
    const value = Math.round(hours);
    return `${value} hour${value === 1 ? "" : "s"}`;
  }
  const days = Math.round(hours / 24);
  return `${days} days`;
}

export function formatPercent(value: number | null, digits = 0) {
  if (value === null) return "–";
  return `${(value * 100).toFixed(digits)}%`;
}

export { DAY_MS };

/* ------------------------------------------------------------------------ */
/* Small-sample guard for computed headlines                                 */
/* ------------------------------------------------------------------------ */

/** Below this many orders a weekday/hour "pattern" is just where a few orders landed. */
export const PATTERN_MIN_ORDERS = 50;
/** Below this many items a share ("49% of…", "100% of users…") overclaims. */
export const SHARE_MIN_ITEMS = 30;

/**
 * Every finding-led title that is computed from a sample goes through here.
 * With enough data it returns the finding; otherwise a neutral title plus a
 * plain note saying why there is no finding. The chart itself always stays.
 */
export function guardedFinding({
  sample,
  min,
  finding,
  neutral,
  noun = "orders",
}: {
  sample: number;
  min: number;
  finding: string;
  neutral: string;
  noun?: string;
}): { title: string; note: string | null } {
  if (sample >= min) return { title: finding, note: null };
  return {
    title: neutral,
    note: sample > 0 ? `Too few ${noun} in this period to call a pattern (${sample.toLocaleString()}).` : null,
  };
}

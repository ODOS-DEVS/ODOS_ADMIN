import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getDeliveryOps, type DeliveryOpsSnapshot } from "@/api/deliveryOpsApi";
import { getOrdersSince, getPaymentsSince, type ListWindow } from "@/api/insightsApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import type { AdminPaymentTransaction, Order } from "@/types";
import { periodPair, startOfDay, addDays } from "@/utils/analyticsInsights";

export type InsightData = {
  orders: ListWindow<Order> | null;
  payments: ListWindow<AdminPaymentTransaction> | null;
  /** Every payment we could read, oldest included, for new-vs-returning. */
  paymentHistory: ListWindow<AdminPaymentTransaction> | null;
  delivery: DeliveryOpsSnapshot | null;
  loadedAt: Date;
};

type RangeSlice = {
  orders: ListWindow<Order> | null;
  /** Only fetched when full history is not; otherwise sliced from it. */
  payments: ListWindow<AdminPaymentTransaction> | null;
  since: Date;
  loadedAt: Date;
};

type StaticSlice = {
  paymentHistory: ListWindow<AdminPaymentTransaction> | null;
  delivery: DeliveryOpsSnapshot | null;
};

/** A wider window already in memory answers a narrower one for this long. */
const WINDOW_REUSE_MS = 2 * 60 * 1000;

function windowSince(days: number, now: Date) {
  const { previous } = periodPair(days, now);
  const weekAgo = startOfDay(addDays(now, -8));
  return previous.from < weekAgo ? previous.from : weekAgo;
}

function sliceWindow<T>(window: ListWindow<T> | null, since: Date, createdAt: (row: T) => string) {
  if (!window) return null;
  const sinceMs = since.getTime();
  return {
    ...window,
    rows: window.rows.filter((row) => new Date(createdAt(row)).getTime() >= sinceMs),
    since: since.toISOString(),
  };
}

/**
 * Raw rows behind the derived figures on the dashboard and analytics pages.
 *
 * Fetches enough history for the selected period plus the period before it
 * (for the comparison), and never less than 8 days so "same time last week"
 * is always computable. Each source is optional: a role without finance
 * access simply gets no payment figures, and a failed call leaves its slot
 * null rather than failing the page.
 *
 * Only the period-dependent lists are refetched when `days` changes; delivery
 * ops and the full payment history are loaded once (and on `reload`). The
 * previous figures stay in `data` while a new period loads, and `rangeLoading`
 * tells the caller to show a per-section "updating" cue rather than a page
 * skeleton. A narrower period inside a recently fetched wider one is sliced
 * locally with no request at all.
 */
export function useInsightData(days: number, { history = false }: { history?: boolean } = {}) {
  const { token } = useAdminAuth();
  const { canAccess } = useAdminPermissions();
  const [range, setRange] = useState<RangeSlice | null>(null);
  const [staticData, setStaticData] = useState<StaticSlice | null>(null);
  const [rangeLoading, setRangeLoading] = useState(true);
  const [staticLoading, setStaticLoading] = useState(true);
  const rangeTicket = useRef(0);
  const staticTicket = useRef(0);
  const cache = useRef<RangeSlice | null>(null);

  const canOrders = canAccess("orders");
  const canFinance = canAccess("finance");

  const loadRange = useCallback(
    async ({ force = false }: { force?: boolean } = {}) => {
      if (!token) return;
      const ticket = ++rangeTicket.current;
      const now = new Date();
      const since = windowSince(days, now);

      const cached = cache.current;
      const sinceForCached = cached ? windowSince(days, cached.loadedAt) : null;
      if (
        !force &&
        cached &&
        sinceForCached &&
        cached.since <= sinceForCached &&
        now.getTime() - cached.loadedAt.getTime() < WINDOW_REUSE_MS &&
        !cached.orders?.truncated &&
        !cached.payments?.truncated
      ) {
        setRange({
          orders: sliceWindow(cached.orders, sinceForCached, (order) => order.createdAt),
          payments: sliceWindow(cached.payments, sinceForCached, (payment) => payment.createdAt),
          since: sinceForCached,
          loadedAt: cached.loadedAt,
        });
        setRangeLoading(false);
        return;
      }

      setRangeLoading(true);
      const [orders, payments] = await Promise.all([
        canOrders ? getOrdersSince(token, since).catch(() => null) : Promise.resolve(null),
        canFinance && !history ? getPaymentsSince(token, since).catch(() => null) : Promise.resolve(null),
      ]);
      if (ticket !== rangeTicket.current) return;
      const next = { orders, payments, since, loadedAt: now };
      cache.current = next;
      setRange(next);
      setRangeLoading(false);
    },
    [canFinance, canOrders, days, history, token],
  );

  const loadStatic = useCallback(async () => {
    if (!token) return;
    const ticket = ++staticTicket.current;
    setStaticLoading(true);
    const [paymentHistory, delivery] = await Promise.all([
      canFinance && history ? getPaymentsSince(token, new Date(0)).catch(() => null) : Promise.resolve(null),
      canOrders ? getDeliveryOps(token).catch(() => null) : Promise.resolve(null),
    ]);
    if (ticket !== staticTicket.current) return;
    setStaticData({ paymentHistory, delivery });
    setStaticLoading(false);
  }, [canFinance, canOrders, history, token]);

  useEffect(() => {
    void loadRange();
  }, [loadRange]);

  useEffect(() => {
    void loadStatic();
  }, [loadStatic]);

  const data = useMemo<InsightData | null>(() => {
    // Hold everything back until both halves have arrived once, so the first
    // paint never mixes a period's figures with a missing history.
    if (!range || !staticData) return null;
    return {
      orders: range.orders,
      // With full history loaded, the windowed list is a slice of it.
      payments:
        history && staticData.paymentHistory
          ? sliceWindow(staticData.paymentHistory, range.since, (row) => row.createdAt)
          : range.payments,
      paymentHistory: staticData.paymentHistory,
      delivery: staticData.delivery,
      loadedAt: range.loadedAt,
    };
  }, [history, range, staticData]);

  const reload = useCallback(
    () => Promise.all([loadRange({ force: true }), loadStatic()]).then(() => undefined),
    [loadRange, loadStatic],
  );

  return { data, loading: rangeLoading || staticLoading, rangeLoading, reload };
}

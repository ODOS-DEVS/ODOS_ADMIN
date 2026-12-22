import { useCallback, useEffect, useRef, useState } from "react";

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

/**
 * Raw rows behind the derived figures on the dashboard and analytics pages.
 *
 * Fetches enough history for the selected period plus the period before it
 * (for the comparison), and never less than 8 days so "same time last week"
 * is always computable. Each source is optional: a role without finance
 * access simply gets no payment figures, and a failed call leaves its slot
 * null rather than failing the page.
 */
export function useInsightData(days: number, { history = false }: { history?: boolean } = {}) {
  const { token } = useAdminAuth();
  const { canAccess } = useAdminPermissions();
  const [data, setData] = useState<InsightData | null>(null);
  const [loading, setLoading] = useState(true);
  const request = useRef(0);

  const canOrders = canAccess("orders");
  const canFinance = canAccess("finance");

  const load = useCallback(async () => {
    if (!token) return;
    const ticket = ++request.current;
    setLoading(true);
    const now = new Date();
    const { previous } = periodPair(days, now);
    const weekAgo = startOfDay(addDays(now, -8));
    const since = previous.from < weekAgo ? previous.from : weekAgo;

    const [orders, payments, paymentHistory, delivery] = await Promise.all([
      canOrders ? getOrdersSince(token, since).catch(() => null) : Promise.resolve(null),
      canFinance && !history ? getPaymentsSince(token, since).catch(() => null) : Promise.resolve(null),
      canFinance && history ? getPaymentsSince(token, new Date(0)).catch(() => null) : Promise.resolve(null),
      canOrders ? getDeliveryOps(token).catch(() => null) : Promise.resolve(null),
    ]);
    if (ticket !== request.current) return;
    setData({
      orders,
      // With full history loaded, the windowed list is a slice of it.
      payments: history && paymentHistory
        ? { ...paymentHistory, rows: paymentHistory.rows.filter((row) => new Date(row.createdAt) >= since), since: since.toISOString() }
        : payments,
      paymentHistory,
      delivery,
      loadedAt: now,
    });
    setLoading(false);
  }, [canFinance, canOrders, days, history, token]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, reload: load };
}

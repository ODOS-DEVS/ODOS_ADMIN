import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from "lucide-react";
import { requestJson } from "@/api/client";
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { TrendChart } from "@/components/charts/TrendChart";
import { InfoTip } from "@/components/analytics/InsightKit";
import { useInsightData } from "@/components/dashboard/useInsightData";
import { compareSameTime } from "@/utils/analyticsInsights";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { formatCurrency, formatCurrencyExact } from "@/utils/format";
import { formatGrowth } from "@/utils/formatGrowth";

type TrendPoint = Record<string, string | number>;

/** Axis ticks: GH₵6k rather than GH₵6,000. */
function compactGhs(value: number) {
  if (Math.abs(value) >= 1000) return `GH₵${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  return `GH₵${Math.round(value)}`;
}

/** "12 Aug", not an ISO timestamp. */
function chartDay(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(parsed);
}

interface SalesData {
  date: string;
  orders: number;
  revenue: number;
}

interface SalesChartResponse {
  period_days: number;
  data: SalesData[];
  summary: {
    total_revenue: number;
    total_orders: number;
    avg_daily_revenue: number;
    avg_order_value: number;
  };
}

interface TopVendor {
  rank: number;
  store_id: string;
  store_name: string;
  store_image: string | null;
  orders: number;
  gmv: number;
  avg_order_value: number;
}

interface KPIMetrics {
  today: {
    orders: number;
    revenue: number;
  };
  this_month: {
    orders: number;
    revenue: number;
    avg_order_value: number;
    growth_vs_last_month: {
      orders_percent: number;
      revenue_percent: number;
    };
  };
  platform: {
    total_users: number;
    active_vendors: number;
    unique_customers: number;
    conversion_rate: number;
  };
}

export default function AdminDashboardPage() {
  const [salesData, setSalesData] = useState<SalesChartResponse | null>(null);
  const [topVendors, setTopVendors] = useState<TopVendor[]>([]);
  const [kpiMetrics, setKpiMetrics] = useState<KPIMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartDays, setChartDays] = useState(7);
  const { token } = useAdminAuth();
  // Paid-today comes from the same order rows and helper as the Dashboard's
  // "N of them are paid (GH₵…)", so the two pages can never disagree.
  const { data: insight, loading: insightLoading } = useInsightData(1);
  // While the order rows load, hold the figure rather than flash the server's
  // different (delivered-only) number first.
  const paidTodayPending = insightLoading && !insight;
  const paidToday = insight?.orders ? compareSameTime(insight.orders.rows, insight.loadedAt).today : null;

  // The range select only drives the sales trend, so it refetches that chart
  // alone; the KPI tiles and top vendors load once and stay put.
  const [chartLoading, setChartLoading] = useState(true);
  const chartTicket = useRef(0);
  const hasChart = useRef(false);

  const fetchOverview = useCallback(async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);
      // The routes live under /admin/dashboard, not /dashboard -- the old
      // axios client pointed at localhost and never got far enough to 404.
      const [vendorsRes, kpiRes] = await Promise.all([
        requestJson<any>(`/admin/dashboard/top-vendors?limit=10&days=30`, { token }),
        requestJson<any>("/admin/dashboard/kpi-metrics", { token }),
      ]);
      setTopVendors(vendorsRes);
      setKpiMetrics(kpiRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, [token]);

  const fetchSalesChart = useCallback(async () => {
    if (!token) return;
    const ticket = ++chartTicket.current;
    setChartLoading(true);
    try {
      const salesRes = await requestJson<any>(`/admin/dashboard/sales-chart?days=${chartDays}`, { token });
      if (ticket !== chartTicket.current) return;
      setSalesData(salesRes);
      hasChart.current = true;
    } catch (err) {
      if (ticket !== chartTicket.current) return;
      // After the first load, keep the previous chart rather than replacing
      // the page with an error.
      if (!hasChart.current) setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      if (ticket === chartTicket.current) setChartLoading(false);
    }
  }, [chartDays, token]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    void fetchSalesChart();
  }, [fetchSalesChart]);

  // Full-page loading only on the first visit; later range changes update
  // the sales trend in place.
  if (loading || (chartLoading && !salesData && !error)) {
    return <LoadingState label="Loading dashboard…" />;
  }

  if (error) {
    return <ErrorState description={error} />;
  }

  // Flat is not good news: only a real change earns a colour.
  const growthTone = (value: number) => (value > 0 ? "text-success-text" : value < 0 ? "text-danger-text" : "text-textMuted");
  // The KPI endpoint returns exactly 0 growth when last month had nothing to
  // compare with, so a 0 next to a non-zero month reads as "none last month".
  const growthText = (percent: number, current: number) =>
    percent === 0 && current > 0
      ? "None last month to compare"
      : `${formatGrowth(percent)} vs last month`;
  const cell = "min-w-0 bg-surface px-4 py-3.5";
  const label = "flex items-center gap-1 text-[13px] font-medium text-textMuted";
  const figure = "figure mt-1.5 text-[26px] font-semibold leading-[30px] text-ink";
  const money = (value: number) => formatCurrencyExact(value);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">Analytics dashboard</h1>
        <p className="mt-1 text-sm text-textMuted">Today, this month and the last 7 days at a glance.</p>
      </div>

      {kpiMetrics && (
        <div className="kpi-strip">
          <div className={cell}>
            <p className={label}>
              {paidToday || paidTodayPending ? "Paid today" : "Delivered today"}
              <InfoTip
                text={
                  paidToday
                    ? "Value of orders placed today whose payment has gone through. The same figure as “N of them are paid” on the Dashboard."
                    : "Value of orders placed today that have already been delivered, as reported by the server."
                }
              />
            </p>
            <p className={figure}>
              {paidTodayPending ? <span className="text-textSubtle">…</span> : money(paidToday ? paidToday.paidValue : kpiMetrics.today.revenue)}
            </p>
            {paidToday ? (
              <p className="mt-1 text-[13px] text-textMuted">
                {paidToday.paid} of {paidToday.placed} order{paidToday.placed === 1 ? "" : "s"}
              </p>
            ) : null}
          </div>
          <div className={cell}>
            <p className={label}>Orders placed today</p>
            <p className={figure}>{kpiMetrics.today.orders}</p>
          </div>
          <div className={cell}>
            <p className={label}>
              Conversion rate
              <InfoTip text="Share of all registered users who have placed at least one order, all time. It is not a visit-to-order rate." />
            </p>
            <p className={figure}>{Math.round(kpiMetrics.platform.conversion_rate)}%</p>
          </div>
          <div className={cell}>
            <p className={label}>Active vendors</p>
            <p className={figure}>{kpiMetrics.platform.active_vendors}</p>
          </div>
        </div>
      )}

      {kpiMetrics && (
        <section className="rounded-card border border-line bg-surface">
          <h2 className="border-b border-lineSoft px-4 py-3 font-display text-base font-semibold text-ink">
            Month-over-month growth
          </h2>
          <div className="kpi-strip-flush">
            <div className={cell}>
              <p className={label}>
                Paid this month
                <InfoTip text="Value of orders placed this month that are paid or delivered." />
              </p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{money(kpiMetrics.this_month.revenue)}</p>
              <p className={`mt-1 text-[13px] tabular-nums ${growthTone(kpiMetrics.this_month.growth_vs_last_month.revenue_percent)}`}>
                {growthText(kpiMetrics.this_month.growth_vs_last_month.revenue_percent, kpiMetrics.this_month.revenue)}
              </p>
            </div>
            <div className={cell}>
              <p className={label}>This month orders</p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{kpiMetrics.this_month.orders}</p>
              <p className={`mt-1 text-[13px] tabular-nums ${growthTone(kpiMetrics.this_month.growth_vs_last_month.orders_percent)}`}>
                {growthText(kpiMetrics.this_month.growth_vs_last_month.orders_percent, kpiMetrics.this_month.orders)}
              </p>
            </div>
            <div className={cell}>
              <p className={label}>
                Average order value, this month
                <InfoTip text="Paid value this month divided by every order placed this month." />
              </p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{money(kpiMetrics.this_month.avg_order_value)}</p>
            </div>
            <div className={cell}>
              <p className={label}>Total users</p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{kpiMetrics.platform.total_users.toLocaleString()}</p>
              <p className="mt-1 text-[13px] text-textMuted">{kpiMetrics.platform.unique_customers.toLocaleString()} have ordered</p>
            </div>
          </div>
        </section>
      )}

      {salesData && (
        <section
          aria-busy={chartLoading || undefined}
          className="rounded-card border border-line bg-surface"
        >
          <div className="flex items-center justify-between gap-3 border-b border-lineSoft px-4 py-3">
            <h2 className="font-display text-base font-semibold text-ink">Sales trend</h2>
            <div className="flex items-center gap-2">
            {chartLoading ? <Loader2 className="size-3.5 animate-spin text-textMuted" aria-label="Updating" /> : null}
            <select
              value={chartDays}
              onChange={(e) => setChartDays(parseInt(e.target.value))}
              className="app-select w-auto"
              aria-label="Sales trend range"
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            </div>
          </div>
          <div className={`transition-opacity duration-200 motion-reduce:transition-none ${chartLoading ? "opacity-60" : ""}`}>
          {/* Two charts rather than one dual-axis chart: revenue and orders
              are different units, and two y-scales make any crossing meaningless. */}
          <div className="grid grid-cols-1 gap-px bg-lineSoft lg:grid-cols-2">
            <div className="bg-surface px-2 pb-2 pt-3">
              <p className="px-2 pb-2 text-[13px] font-medium text-textMuted">Revenue</p>
              <TrendChart
                data={salesData.data as unknown as TrendPoint[]}
                xKey="date"
                series={[{ key: "revenue", label: "Revenue", colorIndex: 0 }]}
                formatValue={(value) => formatCurrency(Math.round(value))}
                formatTick={compactGhs}
                formatX={chartDay}
                fillDays={chartDays}
                height={240}
                emptyMessage="No revenue in this period."
              />
            </div>
            <div className="bg-surface px-2 pb-2 pt-3">
              <p className="px-2 pb-2 text-[13px] font-medium text-textMuted">Orders</p>
              <TrendChart
                data={salesData.data as unknown as TrendPoint[]}
                xKey="date"
                series={[{ key: "orders", label: "Orders", colorIndex: 0 }]}
                formatValue={(value) => Math.round(value).toLocaleString()}
                formatX={chartDay}
                fillDays={chartDays}
                integer
                height={240}
                emptyMessage="No orders in this period."
              />
            </div>
          </div>
          <div className="kpi-strip-flush mt-2 border-t border-lineSoft">
            <div className={cell}>
              <p className={label}>Total revenue</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-ink">{money(salesData.summary.total_revenue)}</p>
            </div>
            <div className={cell}>
              <p className={label}>Total orders</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-ink">{salesData.summary.total_orders}</p>
            </div>
            <div className={cell}>
              <p className={label}>Daily average</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-ink">{money(salesData.summary.avg_daily_revenue)}</p>
            </div>
            <div className={cell}>
              <p className={label}>Average order value, last {chartDays} days</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-ink">{money(salesData.summary.avg_order_value)}</p>
            </div>
          </div>
          </div>
        </section>
      )}

      {topVendors.length > 0 && (
        <section className="overflow-hidden rounded-card border border-line bg-surface">
          <h2 className="border-b border-lineSoft px-4 py-3 font-display text-base font-semibold text-ink">
            Top vendors, last 30 days
          </h2>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[34rem] text-[13.5px]">
              <thead>
                <tr className="border-b border-line">
                  <th className="h-9 px-4 text-left text-[12.5px] font-medium text-textMuted">Rank</th>
                  <th className="h-9 px-4 text-left text-[12.5px] font-medium text-textMuted">Store</th>
                  <th className="h-9 px-4 text-right text-[12.5px] font-medium text-textMuted">Orders</th>
                  <th className="h-9 px-4 text-right text-[12.5px] font-medium text-textMuted">GMV</th>
                  <th className="h-9 px-4 text-right text-[12.5px] font-medium text-textMuted">AOV</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-lineSoft">
                {topVendors.map((vendor) => (
                  <tr key={vendor.store_id} className="transition-colors hover:bg-surfaceMuted">
                    <td className="h-12 px-4 tabular-nums text-textMuted">{vendor.rank}</td>
                    <td className="px-4">
                      <div className="flex items-center gap-3">
                        {vendor.store_image && (
                          <img
                            src={vendor.store_image}
                            alt={vendor.store_name}
                            className="size-8 rounded-control border border-lineSoft object-cover"
                          />
                        )}
                        <span className="text-ink">{vendor.store_name}</span>
                      </div>
                    </td>
                    <td className="px-4 text-right tabular-nums text-ink">{vendor.orders}</td>
                    <td className="px-4 text-right font-medium tabular-nums text-ink">{money(vendor.gmv)}</td>
                    {/* GMV ÷ orders, computed here: the endpoint's avg_order_value averages
                        whole baskets, so it can exceed the store's own GMV per order
                        (backend follow-up). */}
                    <td className="px-4 text-right tabular-nums text-ink">{money(vendor.orders > 0 ? vendor.gmv / vendor.orders : 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

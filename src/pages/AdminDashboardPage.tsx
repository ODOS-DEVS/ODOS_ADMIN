import React, { useEffect, useState } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { requestJson } from "@/api/client";
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { CHART_INK, colorAt } from "@/components/charts/chartPalette";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";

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

  useEffect(() => {
    fetchDashboardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartDays, token]);

  const fetchDashboardData = async () => {
    if (!token) return;
    try {
      setLoading(true);
      setError(null);

      // Fetch all data in parallel
      // The routes live under /admin/dashboard, not /dashboard -- the old
      // axios client pointed at localhost and never got far enough to 404.
      const [salesRes, vendorsRes, kpiRes] = await Promise.all([
        requestJson<any>(`/admin/dashboard/sales-chart?days=${chartDays}`, { token }),
        requestJson<any>(`/admin/dashboard/top-vendors?limit=10&days=30`, { token }),
        requestJson<any>("/admin/dashboard/kpi-metrics", { token }),
      ]);

      setSalesData(salesRes);
      setTopVendors(vendorsRes);
      setKpiMetrics(kpiRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading dashboard…" />;
  }

  if (error) {
    return <ErrorState description={error} />;
  }

  const growthTone = (value: number) => (value >= 0 ? "text-success-text" : "text-danger-text");
  const cell = "min-w-0 bg-surface px-4 py-3.5";
  const label = "text-[13px] font-medium text-textMuted";
  const figure = "figure mt-1.5 text-[26px] font-semibold leading-[30px] text-ink";
  const money = (value: number) => `GH₵${value.toFixed(2)}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">Dashboard</h1>
        <p className="mt-1 text-sm text-textMuted">Real-time marketplace metrics and insights</p>
      </div>

      {kpiMetrics && (
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
          <div className={cell}>
            <p className={label}>Today's revenue</p>
            <p className={figure}>{money(kpiMetrics.today.revenue)}</p>
          </div>
          <div className={cell}>
            <p className={label}>Today's orders</p>
            <p className={figure}>{kpiMetrics.today.orders}</p>
          </div>
          <div className={cell}>
            <p className={label}>Conversion rate</p>
            <p className={figure}>{kpiMetrics.platform.conversion_rate.toFixed(2)}%</p>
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
          <div className="grid grid-cols-2 gap-px bg-lineSoft md:grid-cols-4">
            <div className={cell}>
              <p className={label}>This month revenue</p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{money(kpiMetrics.this_month.revenue)}</p>
              <p className={`mt-1 text-[13px] tabular-nums ${growthTone(kpiMetrics.this_month.growth_vs_last_month.revenue_percent)}`}>
                {kpiMetrics.this_month.growth_vs_last_month.revenue_percent >= 0 ? '+' : ''}{kpiMetrics.this_month.growth_vs_last_month.revenue_percent.toFixed(1)}% vs last month
              </p>
            </div>
            <div className={cell}>
              <p className={label}>This month orders</p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{kpiMetrics.this_month.orders}</p>
              <p className={`mt-1 text-[13px] tabular-nums ${growthTone(kpiMetrics.this_month.growth_vs_last_month.orders_percent)}`}>
                {kpiMetrics.this_month.growth_vs_last_month.orders_percent >= 0 ? '+' : ''}{kpiMetrics.this_month.growth_vs_last_month.orders_percent.toFixed(1)}% vs last month
              </p>
            </div>
            <div className={cell}>
              <p className={label}>Average order value</p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{money(kpiMetrics.this_month.avg_order_value)}</p>
            </div>
            <div className={cell}>
              <p className={label}>Total users</p>
              <p className="figure mt-1 text-xl font-semibold text-ink">{kpiMetrics.platform.total_users.toLocaleString()}</p>
              <p className="mt-1 text-[13px] text-textMuted">{kpiMetrics.platform.unique_customers.toLocaleString()} active</p>
            </div>
          </div>
        </section>
      )}

      {salesData && (
        <section className="rounded-card border border-line bg-surface">
          <div className="flex items-center justify-between gap-3 border-b border-lineSoft px-4 py-3">
            <h2 className="font-display text-base font-semibold text-ink">Sales trend</h2>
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
          <div className="px-2 pt-4">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={salesData.data} margin={{ top: 8, right: 8, bottom: 4, left: 8 }}>
                <CartesianGrid stroke={CHART_INK.grid} vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: CHART_INK.label }} axisLine={{ stroke: CHART_INK.axis }} tickLine={false} />
                <YAxis yAxisId="left" width={60} tick={{ fontSize: 12, fill: CHART_INK.label }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="right" orientation="right" width={40} tick={{ fontSize: 12, fill: CHART_INK.label }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: "1px solid #dddbd5", boxShadow: "0 12px 32px -8px rgb(29 28 25 / .18)", fontSize: 13 }}
                />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 13, color: CHART_INK.label }} />
                <Line yAxisId="left" type="monotone" dataKey="revenue" stroke={colorAt(0)} strokeWidth={2} dot={false} name="Revenue (GH₵)" />
                <Line yAxisId="right" type="monotone" dataKey="orders" stroke={colorAt(1)} strokeWidth={2} dot={false} name="Orders" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-px border-t border-lineSoft bg-lineSoft md:grid-cols-4">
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
              <p className={label}>Average order value</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-ink">{money(salesData.summary.avg_order_value)}</p>
            </div>
          </div>
        </section>
      )}

      {topVendors.length > 0 && (
        <section className="overflow-hidden rounded-card border border-line bg-surface">
          <h2 className="border-b border-lineSoft px-4 py-3 font-display text-base font-semibold text-ink">
            Top vendors, last 30 days
          </h2>
          <div className="overflow-x-auto">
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
                    <td className="px-4 text-right tabular-nums text-ink">{money(vendor.avg_order_value)}</td>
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

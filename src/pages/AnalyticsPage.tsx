import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  PackageX,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  getDashboardOverview,
  getKpiMetrics,
  getSalesChart,
  getTopVendors,
  type AdminKpiMetrics,
  type SalesChart,
  type TopVendor,
} from "@/api/dashboardApi";
import { getFinanceOverview } from "@/api/financeApi";
import { getCategoryRevenue, getChurnRiskCount, getCustomerSegments, type CustomerSegment } from "@/api/insightsApi";
import { getPromoAnalyticsOverview, type PromoAnalyticsOverview } from "@/api/promoAnalyticsApi";
import {
  DeltaText,
  FindingSection,
  FunnelBars,
  HourHeatmap,
  InfoTip,
  InsightCard,
  SplitBar,
  TrendStat,
} from "@/components/analytics/InsightKit";
import { useInsightData } from "@/components/dashboard/useInsightData";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { exportCsv } from "@/utils/exportCsv";
import {
  WEEKDAYS_MON_FIRST,
  busiestSlots,
  dailySeries,
  formatPercent,
  guardedFinding,
  hourByWeekday,
  hourLabel,
  newVsReturning,
  PATTERN_MIN_ORDERS,
  SHARE_MIN_ITEMS,
  orderFunnel,
  paymentOutcomes,
  percentChange,
  periodPair,
  totalsFor,
} from "@/utils/analyticsInsights";
import { AnalyticsSkeleton } from "@/components/analytics/AnalyticsUi";
import {
  AdminHeaderActions,
  HeaderActionButton,
} from "@/components/admin/AdminShell";
import { AdminPageIntro } from "@/components/admin/PageIntro";
import {
  getCustomerMetrics,
  getProductMetrics,
  type CategoryPerformance,
  type CustomerMetrics,
  type ProductMetrics,
} from "@/api/marketplaceAnalyticsApi";
import { BarChart } from "@/components/charts/BarChart";
import { StatusBar } from "@/components/charts/StatusBar";
import { ChartCard, ChartLegend, RangeControl, UpdatingRegion } from "@/components/charts/ChartCard";
import { CATEGORICAL, OVERFLOW_COLOR, withOverflow } from "@/components/charts/chartPalette";
import { RankedBars } from "@/components/charts/RankedBars";
import { TrendChart } from "@/components/charts/TrendChart";
import { MetricStat } from "@/components/directory/MetricStat";

import { DataTable } from "@/components/tables/DataTable";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatePill } from "@/components/directory/StatePill";
import { labelForStatus, toneForStatus } from "@/components/directory/statusTone";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { AdminFinanceOverview, DashboardPayload, Order } from "@/types";
import {
  buildAnalyticsSnapshot,
  buildOrderStatusMix,
} from "@/utils/analyticsMetrics";
import { formatCurrency, formatDateTime } from "@/utils/format";

/** Axis ticks: GH₵6k rather than GH₵6,000, so the plot keeps its width. */
function formatCompactGhs(value: number) {
  if (Math.abs(value) >= 1000) {
    return `GH₵${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  }
  return `GH₵${Math.round(value)}`;
}

/** Axis/tooltip label for a daily bucket — "12 Aug", not an ISO timestamp. */
function formatChartDay(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(parsed);
}

type BriefAnalyticsState = {
  dashboard: DashboardPayload;
  finance: AdminFinanceOverview | null;
  kpi: AdminKpiMetrics | null;
  categories: CategoryPerformance[];
  products: ProductMetrics | null;
  customers: CustomerMetrics | null;
  sales: SalesChart | null;
  topVendors: TopVendor[];
  segments: { totalUsers: number; segments: CustomerSegment[] } | null;
  churnRisk: number | null;
  promo: PromoAnalyticsOverview | null;
};

type PeriodSlice = Pick<BriefAnalyticsState, "sales" | "topVendors" | "promo">;
type BaseSlice = Omit<BriefAnalyticsState, keyof PeriodSlice>;

const DEFINITIONS = {
  gross: "Money customers paid through checkout, all time, before refunds and fees.",
  sales: "Value of orders a store has accepted (confirmed, packing, ready, out for delivery or delivered). Unpaid, unaccepted and cancelled orders are not counted.",
  placed: "Every checkout that created an order, paid or not.",
  average: "Confirmed sales divided by confirmed orders.",
  customers: "Distinct customers with at least one successful payment in the period.",
  commission: "ODOS's share of sales, as currently held in the platform ledger.",
  newCustomer: "Paid for the first time in this period. Returning customers had paid at least once before it.",
  failure: "Failed payments divided by payments that finished (paid or failed). Payments still waiting are left out.",
  gmv: "Gross merchandise value: the value of items sold by the store in accepted orders, before refunds and fees.",
};

const RANGE_OPTIONS = [
  { value: 7, label: "7d" },
  { value: 30, label: "30d" },
  { value: 90, label: "90d" },
];

const SEGMENT_LABELS: Record<string, string> = {
  new: "New",
  active: "Active",
  at_risk: "At risk",
  dormant: "Dormant",
  vip: "VIP",
  high_churn_risk: "Likely to stop buying",
};

function segmentLabel(segment: string) {
  return SEGMENT_LABELS[segment] ?? segment.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

function channelLabel(type: string) {
  return type === "voucher" ? "Vouchers" : type === "banner" ? "Banners" : type === "campaign" ? "Campaigns" : type;
}

export function AnalyticsPage() {
  const { token } = useAdminAuth();
  const { canAccess } = useAdminPermissions();
  const navigate = useNavigate();
  const [compare, setCompare] = useState(true);
  const [base, setBase] = useState<BaseSlice | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rangeDays, setRangeDays] = useState(30);
  const {
    data: insight,
    reload: reloadInsight,
    rangeLoading: insightRangeLoading,
  } = useInsightData(rangeDays, { history: true });

  // Period-dependent sources, kept apart from the all-time ones so switching
  // the period refetches only these and never drops back to the page skeleton.
  const [period, setPeriod] = useState<PeriodSlice | null>(null);
  const [periodLoading, setPeriodLoading] = useState(true);
  const periodTicket = useRef(0);
  const periodBusy = periodLoading || insightRangeLoading;

  const loadAnalytics = useCallback(
    async (background = false) => {
      if (!token) return;

      if (background) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        // The dashboard payload is the only hard requirement — the rest degrade
        // to an empty chart rather than taking the whole page down with them.
        const dashboard = await getDashboardOverview(token);
        const [finance, kpi, categories, products, customers, segments, churnRisk] =
          await Promise.all([
            getFinanceOverview(token).catch(() => null),
            getKpiMetrics(token).catch(() => null),
            getCategoryRevenue(token, 8).catch(() => []),
            getProductMetrics(token).catch(() => null),
            getCustomerMetrics(token).catch(() => null),
            getCustomerSegments(token).catch(() => null),
            getChurnRiskCount(token).catch(() => null),
          ]);
        setBase({ dashboard, finance, kpi, categories, products, customers, segments, churnRisk });
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load analytics.");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token],
  );

  const loadPeriod = useCallback(async () => {
    if (!token) return;
    const ticket = ++periodTicket.current;
    setPeriodLoading(true);
    const [sales, topVendors, promo] = await Promise.all([
      getSalesChart(token, rangeDays).catch(() => null),
      getTopVendors(token, { limit: 6, days: rangeDays }).catch(() => [] as TopVendor[]),
      canAccess("promotions")
        ? getPromoAnalyticsOverview(token, { days: rangeDays }).catch(() => null)
        : Promise.resolve(null),
    ]);
    if (ticket !== periodTicket.current) return;
    setPeriod({ sales, topVendors, promo });
    setPeriodLoading(false);
  }, [canAccess, rangeDays, token]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    void loadPeriod();
  }, [loadPeriod]);

  const state = useMemo<BriefAnalyticsState | null>(
    () => (base && period ? { ...base, ...period } : null),
    [base, period],
  );

  const snapshot = useMemo(
    () => (state ? buildAnalyticsSnapshot(state.dashboard, state.finance) : null),
    [state],
  );

  const orderStatusMix = useMemo(
    () => (state ? buildOrderStatusMix(state.dashboard.recentOrders) : []),
    [state],
  );

  /**
   * Which days of the week actually carry the orders.
   *
   * Derived from the daily series rather than fetched: the question is about
   * staffing and dispatch rhythm, and averaging per weekday answers it without
   * another endpoint. Averages, not totals — a 90-day window contains more
   * Mondays than a 30-day one, so totals would just track the window length.
   */
  const weekdayRows = useMemo(() => {
    const points = state?.sales?.data ?? [];
    if (points.length === 0) return [];
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const buckets = names.map((label) => ({ label, total: 0, days: 0 }));
    for (const point of points) {
      const parsed = new Date(point.date);
      if (Number.isNaN(parsed.getTime())) continue;
      const bucket = buckets[parsed.getDay()];
      bucket.total += point.orders;
      bucket.days += 1;
    }
    // Monday-first reads better than the JS Sunday-first ordering.
    const ordered = [...buckets.slice(1), buckets[0]];
    return ordered.map((bucket) => ({
      label: bucket.label,
      value: bucket.days > 0 ? Number((bucket.total / bucket.days).toFixed(1)) : 0,
      caption: `${bucket.days} day${bucket.days === 1 ? "" : "s"} in range`,
    }));
  }, [state?.sales?.data]);

  const pipelineRows = useMemo(
    () => (state ? withOverflow(orderStatusMix.map((item) => ({ label: labelForStatus(String(item.label)), value: item.count }))) : []),
    [orderStatusMix, state],
  );

  // The skeleton is for the first visit only; a period switch keeps the page.
  if (isLoading || (!state && !error && (periodLoading || !base))) {
    return <AnalyticsSkeleton />;
  }

  if (error || !state || !snapshot) {
    return (
      <ErrorState
        description={error ?? "Analytics are unavailable right now."}
        onRetry={() => void loadAnalytics()}
      />
    );
  }

  const { dashboard, finance } = state;
  const { stats } = dashboard;
  const grossCollected = finance?.grossCollectedTotal ?? stats.totalRevenue;
  const paidOrders = finance?.paidOrderCount ?? stats.totalOrders;

  // ---- Period derivations (all from the raw order / payment lists) ----
  const now = insight?.loadedAt ?? new Date();
  const periods = periodPair(rangeDays, now);
  const orderRows = insight?.orders?.rows ?? null;
  const showCompare = compare && Boolean(orderRows && !insight?.orders?.truncated);
  const periodLabel = `vs the ${rangeDays} days before`;
  const current = orderRows ? totalsFor(orderRows, periods.current.from, periods.current.to) : null;
  const previous = orderRows ? totalsFor(orderRows, periods.previous.from, periods.previous.to) : null;
  const series = orderRows ? dailySeries(orderRows, rangeDays, now) : null;
  // Order pipeline follows the period like the rest of the page: every order
  // placed in it, by current status. Falls back to the latest orders only when
  // the order list could not be read.
  const periodStatusCounts = new Map<string, number>();
  if (orderRows) {
    const from = periods.current.from.getTime();
    const to = periods.current.to.getTime();
    for (const order of orderRows) {
      const at = new Date(order.createdAt).getTime();
      if (at < from || at > to) continue;
      periodStatusCounts.set(order.status, (periodStatusCounts.get(order.status) ?? 0) + 1);
    }
  }
  const pipelineFromPeriod = Boolean(orderRows);
  const pipeline = pipelineFromPeriod
    ? withOverflow([...periodStatusCounts].map(([status, count]) => ({ label: labelForStatus(status), value: count })))
    : pipelineRows;
  const pipelineTotal = pipeline.reduce((sum, row) => sum + row.value, 0);
  const seriesTotal = (key: "sales" | "orders" | "previousSales" | "previousOrders") =>
    series ? series.reduce((sum, point) => sum + point[key], 0) : 0;
  const spark = (key: "sales" | "orders") => {
    if (!series) return undefined;
    const step = Math.max(1, Math.ceil(series.length / 30));
    const out: number[] = [];
    for (let index = 0; index < series.length; index += step) {
      out.push(series.slice(index, index + step).reduce((sum, point) => sum + point[key], 0));
    }
    return out;
  };
  const avgSale = (totals: NonNullable<typeof current>) => (totals.sales > 0 ? totals.salesValue / totals.sales : 0);
  const history = insight?.paymentHistory?.rows ?? null;
  const customerSplit = history
    ? {
        current: newVsReturning(history, periods.current.from, periods.current.to),
        previous: newVsReturning(history, periods.previous.from, periods.previous.to),
      }
    : null;
  const heat = orderRows ? hourByWeekday(orderRows, periods.current.from, periods.current.to) : null;
  const busy = heat ? busiestSlots(heat.grid) : null;
  const funnel = orderRows ? orderFunnel(orderRows, periods.current.from, periods.current.to) : null;
  const payments = insight?.payments ? paymentOutcomes(insight.payments.rows, periods.current.from, periods.current.to) : null;
  const deliveryRows = insight?.delivery
    ? Object.entries(insight.delivery.stageCounts).map(([key, value]) => ({ key, label: labelForStatus(key), value }))
    : [];
  const topPromo = state.promo?.topPerformers.find((performer) => performer.impressions > 0) ?? null;
  const formatDay = (date: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(date);
  const periodRangeLabel = `${formatDay(periods.current.from)} – ${formatDay(now)}${
    showCompare ? `, compared with ${formatDay(periods.previous.from)} – ${formatDay(new Date(periods.current.from.getTime() - 1))}` : ""
  }`;

  // ---- Findings: the sentence each section leads with ----
  const salesChange = current && previous ? percentChange(current.salesValue, previous.salesValue) : null;
  const revenueFinding = !current
    ? `${formatCurrency(Math.round(state.sales?.totalRevenue ?? 0))} paid and delivered in ${rangeDays} days`
    : current.salesValue === 0
      ? `No confirmed sales in the last ${rangeDays} days`
      : showCompare && salesChange !== null
        ? `Confirmed sales ${salesChange >= 0 ? "up" : "down"} ${Math.abs(Math.round(salesChange))}% to ${formatCurrency(Math.round(current.salesValue))}`
        : showCompare && previous && previous.salesValue === 0
          ? `${formatCurrency(Math.round(current.salesValue))} in confirmed sales, from none the ${rangeDays} days before`
          : `${formatCurrency(Math.round(current.salesValue))} in confirmed sales from ${current.sales} order${current.sales === 1 ? "" : "s"}`;
  const paidStage = funnel?.stages[1];
  const placedStage = funnel?.stages[0];
  const journeyFinding =
    !funnel || !placedStage || placedStage.count === 0
      ? "No orders placed in this period"
      : paidStage && paidStage.count < placedStage.count
        ? `${placedStage.count - paidStage.count} of ${placedStage.count} orders were never paid for`
        : `Every order placed was paid for; ${funnel.stages[4].count} delivered so far`;
  const customerFinding = !customerSplit
    ? `${state.customers?.totalCustomers ?? 0} customers on ODOS`
    : customerSplit.current.customers === 0
      ? `No customer paid in the last ${rangeDays} days`
      : customerSplit.current.returning === 0
        ? `${customerSplit.current.customers} customer${customerSplit.current.customers === 1 ? "" : "s"} paid, all of them for the first time`
        : `${customerSplit.current.returning} of ${customerSplit.current.customers} paying customers had bought before`;
  const biggestSegment = state.segments?.segments.reduce<CustomerSegment | null>(
    (best, segment) => (best === null || segment.userCount > best.userCount ? segment : best),
    null,
  );
  const segmentGuard = guardedFinding({
    sample: state.segments?.totalUsers ?? 0,
    min: SHARE_MIN_ITEMS,
    noun: "users",
    neutral: "Customer segments",
    finding:
      biggestSegment && state.segments && state.segments.totalUsers > 0
        ? `${Math.round((biggestSegment.userCount / state.segments.totalUsers) * 100)}% of users are in the ${segmentLabel(biggestSegment.segment).toLowerCase()} segment`
        : "Customer segments",
  });
  const segmentFinding = segmentGuard.title;
  const busyGuard = guardedFinding({
    sample: busy?.total ?? 0,
    min: PATTERN_MIN_ORDERS,
    neutral: "Orders by weekday and hour",
    finding: busy ? `Most orders come in around ${hourLabel(busy.peakHour)}; ${Math.round(busy.weekendShare * 100)}% arrive at weekends` : "",
  });
  const topStore = state.topVendors?.[0];
  const topStoreShare =
    topStore && state.topVendors.length > 0
      ? topStore.gmv / Math.max(state.topVendors.reduce((sum, vendor) => sum + vendor.gmv, 0), 1)
      : null;
  const topStoreOrders = (state.topVendors ?? []).reduce((sum, vendor) => sum + vendor.orders, 0);
  const storeGuard = guardedFinding({
    sample: topStoreOrders,
    min: SHARE_MIN_ITEMS,
    neutral: "Top stores by sales",
    finding: "",
  });
  const storeFinding = topStore && storeGuard.note === null && topStoreOrders >= SHARE_MIN_ITEMS
    ? `${topStore.storeName} leads with ${formatCurrency(Math.round(topStore.gmv))}${
        topStoreShare !== null && state.topVendors.length > 1 ? `, ${Math.round(topStoreShare * 100)}% of the top ${state.topVendors.length}` : ""
      }`
    : topStore
      ? storeGuard.title
      : `No store sales in the last ${rangeDays} days`;
  const paymentFinding = payments
    ? payments.failureRate === null
      ? `No payment finished in the last ${rangeDays} days`
      : `${formatPercent(payments.failureRate)} of finished payments failed`
    : finance
      ? `${formatCurrency(Math.round(finance.refundedTotal))} refunded to customers so far`
      : "Payments";
  const promoFinding = state.promo
    ? state.promo.totalRedemptions === 0
      ? "No promotion has been redeemed in this period"
      : `${state.promo.totalRedemptions} redemptions, ${formatCurrency(Math.round(state.promo.totalDiscountGiven))} in discounts`
    : "Promotions";

  return (
    <div className="space-y-5">
      <AdminPageIntro
        eyebrow="Insights"
        title="Analytics"
        description="How the marketplace is doing: money, orders, customers, stores and promotions. The all-time figures come first; every section after the period bar follows the period you pick."
        meta={`Updated ${formatDateTime(new Date().toISOString())}`}
        actions={
          <AdminHeaderActions>
            <HeaderActionButton
              variant="secondary"
              leftIcon={<RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />}
              onClick={() => {
                void loadAnalytics(true);
                void loadPeriod();
                void reloadInsight();
              }}
              disabled={isRefreshing}
            >
              Refresh
            </HeaderActionButton>
            <HeaderActionButton
              variant="secondary"
              onClick={() => navigate("/analytics/full")}
            >
              Full report
            </HeaderActionButton>
          </AdminHeaderActions>
        }
      />

      <section aria-labelledby="alltime-title" className="space-y-2">
        {/* Above the period bar on purpose: these figures do not follow it. */}
        <h2 id="alltime-title" className="text-[13px] font-medium text-textMuted">
          <span className="text-ink">All time</span>, with this month against last month. The period below does not change these.
        </h2>
        <div className="kpi-strip">
          <MetricStat
            label="Gross collected"
            value={formatCurrency(Math.round(grossCollected))}
            icon={CircleDollarSign}
            tone="success"
            delta={
              state.kpi
                ? { percent: state.kpi.revenueGrowthPercent, label: "this month vs last" }
                : undefined
            }
            caption={state.kpi ? undefined : "Checkout value processed"}
          />
          <MetricStat
            label="Paid orders"
            value={new Intl.NumberFormat("en-GH").format(paidOrders)}
            icon={ShoppingCart}
            delta={
              state.kpi
                ? { percent: state.kpi.ordersGrowthPercent, label: "this month vs last" }
                : undefined
            }
            caption={state.kpi ? undefined : `${stats.ordersToday} today`}
          />
          <MetricStat
            label="Avg order value"
            value={formatCurrency(Math.round(snapshot.paidAverageOrderValue))}
            icon={TrendingUp}
            tone="info"
            caption="Per paid checkout"
          />
          <MetricStat
            label="Commission"
            value={formatCurrency(Math.round(finance?.commissionBalance ?? 0))}
            icon={Wallet}
            caption="ODOS platform share"
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-surface px-4 py-2.5">
        <span className="text-[13.5px] font-medium text-ink">Period</span>
        <RangeControl
          ariaLabel="Period for every section on this page"
          options={RANGE_OPTIONS.map((option) => ({ ...option, label: `Last ${option.value} days` }))}
          value={rangeDays}
          onChange={setRangeDays}
          pending={periodBusy}
        />
        <label className="inline-flex cursor-pointer items-center gap-2 text-[13.5px] text-ink2">
          <input
            type="checkbox"
            checked={compare}
            onChange={(event) => setCompare(event.target.checked)}
            className="size-4 rounded-[4px] accent-accent"
          />
          Compare with the {rangeDays} days before
        </label>
        <span className="ml-auto text-[12.5px] text-textMuted">
          {periodRangeLabel}
        </span>
      </div>

      <UpdatingRegion busy={periodBusy} className="space-y-5">
        {/* ---------------------------------------------------------------- */}
        <FindingSection
          id="revenue"
          kicker="Revenue and orders"
          finding={revenueFinding}
          context={`Confirmed sales and orders placed, last ${rangeDays} days${showCompare ? `, against the ${rangeDays} days before` : ""}.`}
        >
          {current && previous ? (
            <div className="kpi-strip">
              <TrendStat
                label="Confirmed sales"
                info={DEFINITIONS.sales}
                value={formatCurrency(Math.round(current.salesValue))}
                spark={spark("sales")}
                delta={showCompare ? <DeltaText percent={percentChange(current.salesValue, previous.salesValue)} label={periodLabel} emptyLabel={`None in the ${rangeDays} days before`} /> : undefined}
              />
              <TrendStat
                label="Orders placed"
                info={DEFINITIONS.placed}
                value={String(current.placed)}
                spark={spark("orders")}
                delta={showCompare ? <DeltaText percent={percentChange(current.placed, previous.placed)} label={periodLabel} emptyLabel={`None in the ${rangeDays} days before`} /> : undefined}
                footnote={`${current.paid} paid, ${current.cancelled} cancelled`}
              />
              <TrendStat
                label="Average sale"
                info={DEFINITIONS.average}
                value={formatCurrency(Math.round(avgSale(current)))}
                delta={showCompare ? <DeltaText percent={percentChange(avgSale(current), avgSale(previous))} label={periodLabel} upIsGood={null} emptyLabel={`No sales in the ${rangeDays} days before`} /> : undefined}
              />
              {customerSplit ? (
                <TrendStat
                  label="Paying customers"
                  info={DEFINITIONS.customers}
                  value={String(customerSplit.current.customers)}
                  delta={showCompare ? <DeltaText percent={percentChange(customerSplit.current.customers, customerSplit.previous.customers)} label={periodLabel} emptyLabel={`None in the ${rangeDays} days before`} /> : undefined}
                />
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <InsightCard
              className="xl:col-span-2"
              title={series ? `${formatCurrency(Math.round(seriesTotal("sales")))} in confirmed sales` : "Revenue"}
              description={series ? `Per day${showCompare ? `; the grey line is the ${rangeDays} days before` : ""}.` : "Paid and delivered orders per day."}
              info={DEFINITIONS.sales}
              legend={
                series && showCompare ? (
                  <ChartLegend
                    items={[
                      { label: `Last ${rangeDays} days`, color: CATEGORICAL[0], value: formatCurrency(Math.round(seriesTotal("sales"))) },
                      { label: `${rangeDays} days before`, color: OVERFLOW_COLOR, shape: "line", value: formatCurrency(Math.round(seriesTotal("previousSales"))) },
                    ]}
                  />
                ) : undefined
              }
              table={series ? {
                filename: `odos-daily-sales-${rangeDays}d.csv`,
                rows: series,
                columns: [
                  { header: "Date", value: (row) => row.date },
                  { header: "Confirmed sales (GHS)", value: (row) => row.sales.toFixed(2), numeric: true },
                  { header: "Orders placed", value: (row) => row.orders, numeric: true },
                  { header: "Date before", value: (row) => row.previousDate },
                  { header: "Sales before (GHS)", value: (row) => row.previousSales.toFixed(2), numeric: true },
                ],
              } : undefined}
            >
              {series ? (
                <TrendChart
                  data={series}
                  xKey="date"
                  series={[{ key: "sales", label: "Confirmed sales", colorIndex: 0 }]}
                  ghost={showCompare ? { key: "previousSales", label: "Before", dateKey: "previousDate" } : undefined}
                  formatValue={(value) => formatCurrency(Math.round(value))}
                  formatTick={formatCompactGhs}
                  formatX={formatChartDay}
                  height={300}
                  emptyMessage="No confirmed sales in this period."
                />
              ) : (
                <TrendChart
                  data={state.sales?.data ?? []}
                  xKey="date"
                  series={[{ key: "revenue", label: "Revenue", colorIndex: 0 }]}
                  formatValue={(value) => formatCurrency(Math.round(value))}
                  formatTick={formatCompactGhs}
                  formatX={formatChartDay}
                  fillDays={rangeDays}
                  height={300}
                  emptyMessage="No paid orders in this period yet."
                />
              )}
            </InsightCard>

            {/* Ranked single-hue bars, not a donut: statuses are words, not colours
                (AMENDMENT 2), and few categories compare better along one baseline. */}
            <InsightCard
              title="Order pipeline"
              description={
                pipelineFromPeriod
                  ? `Where the ${pipelineTotal} orders placed in the last ${rangeDays} days sit now.`
                  : `Latest ${dashboard.recentOrders.length} orders, by current status.`
              }
              table={{
                filename: "odos-order-pipeline.csv",
                rows: pipeline,
                columns: [
                  { header: "Status", value: (row) => row.label },
                  { header: "Orders", value: (row) => row.value, numeric: true },
                  { header: "Share", value: (row) => `${pipelineTotal ? Math.round((row.value / pipelineTotal) * 100) : 0}%`, numeric: true },
                ],
              }}
            >
              <RankedBars
                rows={pipeline.map((row) => ({
                  id: row.label,
                  label: row.label,
                  caption: `${pipelineTotal ? Math.round((row.value / pipelineTotal) * 100) : 0}% of ${pipelineFromPeriod ? "these orders" : "recent orders"}`,
                  value: row.value,
                  valueLabel: String(row.value),
                }))}
                emptyMessage="No recent orders to break down."
              />
            </InsightCard>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <InsightCard
              className="xl:col-span-2"
              title={series ? `${seriesTotal("orders")} orders placed` : "Orders per day"}
              description={`Orders per day, same period as revenue${series && showCompare ? `; grey is the ${rangeDays} days before` : ""}.`}
              info={DEFINITIONS.placed}
            >
              {series ? (
                <TrendChart
                  data={series}
                  xKey="date"
                  series={[{ key: "orders", label: "Orders", colorIndex: 0 }]}
                  ghost={showCompare ? { key: "previousOrders", label: "Before", dateKey: "previousDate" } : undefined}
                  formatValue={(value) => `${new Intl.NumberFormat("en-GH").format(value)} ${value === 1 ? "order" : "orders"}`}
                  formatTick={(value) => String(value)}
                  formatX={formatChartDay}
                  integer
                  height={200}
                  emptyMessage="No orders in this period yet."
                />
              ) : (
                <TrendChart
                  data={state.sales?.data ?? []}
                  xKey="date"
                  series={[{ key: "orders", label: "Orders", colorIndex: 0 }]}
                  formatValue={(value) => `${new Intl.NumberFormat("en-GH").format(value)} ${value === 1 ? "order" : "orders"}`}
                  formatTick={(value) => String(value)}
                  formatX={formatChartDay}
                  fillDays={rangeDays}
                  integer
                  height={200}
                  emptyMessage="No orders in this period yet."
                />
              )}
            </InsightCard>

            <ChartCard
              title="Orders by weekday"
              description={`Average confirmed orders by weekday.${busyGuard.note ? ` ${busyGuard.note}` : ""}`}
            >
              <BarChart
                rows={weekdayRows}
                orientation="vertical"
                color={CATEGORICAL[0]}
                formatValue={(value) => `${value} order${value === 1 ? "" : "s"} avg`}
                formatTick={(value) => (Number.isInteger(value) ? String(value) : value.toFixed(1))}
                height={220}
                emptyMessage="Not enough history to show a weekday pattern."
              />
            </ChartCard>
          </div>

          {heat && busy ? (
            <InsightCard
              title={busyGuard.title}
              description={`Orders placed by weekday and hour, last ${rangeDays} days, Ghana time. Darker means more.${busyGuard.note ? ` ${busyGuard.note}` : ""}`}
              info="Use it to plan support and dispatch cover, and to time promotions and push notifications."
              table={{
                filename: `odos-orders-by-hour-${rangeDays}d.csv`,
                rows: heat.grid.flatMap((row, day) => row.map((count, hour) => ({ day: WEEKDAYS_MON_FIRST[day], hour: hourLabel(hour), count }))).filter((row) => row.count > 0),
                columns: [
                  { header: "Weekday", value: (row) => row.day },
                  { header: "Hour", value: (row) => row.hour },
                  { header: "Orders", value: (row) => row.count, numeric: true },
                ],
              }}
            >
              <HourHeatmap grid={heat.grid} />
            </InsightCard>
          ) : null}
        </FindingSection>

        {/* ---------------------------------------------------------------- */}
        {funnel ? (
          <FindingSection
            id="journey"
            kicker="From checkout to doorstep"
            finding={journeyFinding}
            context="Where orders placed in the period stopped, and what is in fulfilment right now."
            action={
              <Button variant="secondary" onClick={() => navigate("/orders/delivery-ops")}>
                Open delivery board
              </Button>
            }
          >
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <InsightCard
                title="Order journey"
                description={`The ${funnel.stages[0].count} orders placed in the last ${rangeDays} days, by how far they got.`}
                table={{
                  filename: `odos-order-journey-${rangeDays}d.csv`,
                  rows: funnel.stages,
                  columns: [
                    { header: "Step", value: (row) => row.label },
                    { header: "Orders", value: (row) => row.count, numeric: true },
                    { header: "Share of placed", value: (row) => (funnel.stages[0].count ? `${Math.round((row.count / funnel.stages[0].count) * 100)}%` : "0%"), numeric: true },
                  ],
                }}
              >
                <FunnelBars
                  stages={funnel.stages}
                  note={`Based on each order's current status.${funnel.cancelled > 0 ? ` ${funnel.cancelled} cancelled.` : ""}`}
                />
              </InsightCard>

              <InsightCard
                title={
                  insight?.delivery
                    ? insight.delivery.totalActive === 0
                      ? "Nothing in fulfilment right now"
                      : `${insight.delivery.totalActive} paid orders in fulfilment, ${insight.delivery.delayedCount} late`
                    : "Fulfilment right now"
                }
                description="Live, not limited to the period: paid orders not yet delivered, by stage."
                info="An order is late when it has stayed in its current stage longer than that stage should take."
                table={insight?.delivery ? {
                  filename: "odos-fulfilment-now.csv",
                  rows: deliveryRows,
                  columns: [
                    { header: "Stage", value: (row) => row.label },
                    { header: "Orders", value: (row) => row.value, numeric: true },
                  ],
                } : undefined}
              >
                {insight?.delivery ? (
                  <div className="space-y-4">
                    <RankedBars
                      rows={deliveryRows.map((row) => ({
                        id: row.key,
                        label: row.label,
                        value: row.value,
                        valueLabel: `${row.value}`,
                      }))}
                      emptyMessage="No paid order is waiting to be fulfilled."
                    />
                    <p className="px-2 text-[13px] text-ink2">
                      {insight.delivery.delayedCount} late
                      {insight.delivery.exceptionsCount > 0
                        ? `, ${insight.delivery.exceptionsCount} with a problem reported by the customer`
                        : ", no problems reported by customers"}
                      .
                    </p>
                  </div>
                ) : (
                  <p className="px-2 py-8 text-center text-[13.5px] text-textMuted">The delivery board is unavailable for your role.</p>
                )}
              </InsightCard>
            </div>
          </FindingSection>
        ) : null}

        {/* ---------------------------------------------------------------- */}
        <FindingSection
          id="customers"
          kicker="Customers"
          finding={customerFinding}
          context="Who is paying, whether they come back, and how the customer base splits."
        >
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <section className="rounded-card border border-line bg-surface p-4">
              <h3 className="flex items-center gap-1 font-display text-base font-semibold text-ink">
                New and returning
                <InfoTip text={DEFINITIONS.newCustomer} />
              </h3>
              <p className="mt-0.5 text-[13px] text-textMuted">Paying customers, last {rangeDays} days.</p>
              <div className="mt-4">
                {customerSplit ? (
                  <SplitBar
                    parts={[
                      { label: "New", value: customerSplit.current.fresh, emphasis: true },
                      { label: "Returning", value: customerSplit.current.returning },
                    ]}
                  />
                ) : (
                  <p className="text-[13.5px] text-textMuted">Needs access to payments.</p>
                )}
              </div>
              {insight?.paymentHistory?.truncated ? (
                <p className="mt-3 text-[12.5px] text-textMuted">Based on the newest 2,000 payments, so some returning customers may show as new.</p>
              ) : null}
            </section>

            <div className="kpi-strip xl:col-span-2">
              <TrendStat label="Customers" info="Accounts that can shop on ODOS." value={String(state.customers?.totalCustomers ?? "–")} />
              <TrendStat label="New today" info="Customer accounts created today." value={String(state.customers?.newCustomersToday ?? "–")} />
              <TrendStat label="Active" info="Customers who placed an order recently, as counted by the analytics service." value={String(state.customers?.activeCustomers ?? "–")} />
              <TrendStat label="Average lifetime spend" info="Total a customer has spent on ODOS, averaged over customers who have bought." value={state.customers ? formatCurrency(Math.round(state.customers.averageLifetimeValue)) : "–"} />
              <TrendStat
                label="Likely to stop buying"
                info="Customers the segmentation model scores at 70% or higher risk of not buying again."
                value={state.churnRisk === null ? "–" : String(state.churnRisk)}
              />
            </div>
          </div>

          {state.segments ? (
            <InsightCard
              title={segmentFinding}
              description={`${state.segments.totalUsers} users, grouped by how they buy.${segmentGuard.note ? ` ${segmentGuard.note}` : ""}`}
              table={{
                filename: "odos-customer-segments.csv",
                rows: state.segments.segments,
                columns: [
                  { header: "Segment", value: (row) => segmentLabel(row.segment) },
                  { header: "Users", value: (row) => row.userCount, numeric: true },
                  { header: "Avg lifetime spend", value: (row) => formatCurrency(row.avgLifetimeSpend), numeric: true },
                  { header: "Avg order value", value: (row) => formatCurrency(row.avgOrderValue), numeric: true },
                  { header: "Avg orders", value: (row) => row.avgOrders.toFixed(1), numeric: true },
                ],
              }}
            >
              <RankedBars
                rows={state.segments.segments.map((segment) => ({
                  id: segment.segment,
                  label: segmentLabel(segment.segment),
                  caption: segment.userCount > 0 ? `${formatCurrency(segment.avgLifetimeSpend)} average lifetime spend` : undefined,
                  value: segment.userCount,
                  valueLabel: `${segment.userCount} user${segment.userCount === 1 ? "" : "s"}`,
                }))}
                emptyMessage="No segments yet."
              />
            </InsightCard>
          ) : null}
        </FindingSection>

        {/* ---------------------------------------------------------------- */}
        <FindingSection
          id="catalog"
          kicker="Stores and products"
          finding={storeFinding}
          context="Which stores, categories and products bring the money in."
        >
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <InsightCard
              title="Top stores"
              description={`By gross merchandise value, last ${rangeDays} days.`}
              info={DEFINITIONS.gmv}
              table={{
                filename: `odos-top-stores-${rangeDays}d.csv`,
                rows: state.topVendors ?? [],
                columns: [
                  { header: "Rank", value: (row) => row.rank, numeric: true },
                  { header: "Store", value: (row) => row.storeName },
                  { header: "Orders", value: (row) => row.orders, numeric: true },
                  { header: "GMV (GHS)", value: (row) => row.gmv.toFixed(2), numeric: true },
                  // Computed here: the backend's avg_order_value can exceed GMV ÷ orders
                  // (backend follow-up), and an average must agree with the figures beside it.
                  { header: "Avg order (GHS)", value: (row) => (row.orders > 0 ? row.gmv / row.orders : 0).toFixed(2), numeric: true },
                ],
              }}
            >
              <RankedBars
                rows={(state.topVendors ?? []).map((vendor) => ({
                  id: vendor.storeId,
                  label: vendor.storeName,
                  caption: `${vendor.orders} order${vendor.orders === 1 ? "" : "s"}, ${formatCurrency(
                    Math.round(vendor.orders > 0 ? vendor.gmv / vendor.orders : 0),
                  )} avg`,
                  value: vendor.gmv,
                  valueLabel: formatCurrency(Math.round(vendor.gmv)),
                }))}
                emptyMessage="No store has recorded a paid order in this period."
              />
            </InsightCard>

            <InsightCard
              className="xl:col-span-2"
              title="Revenue by category"
              description="Which parts of the catalog actually earn, all time."
              table={{
                filename: "odos-category-revenue.csv",
                rows: state.categories ?? [],
                columns: [
                  { header: "Category", value: (row) => row.category },
                  { header: "Orders", value: (row) => row.orders, numeric: true },
                  { header: "Revenue (GHS)", value: (row) => row.revenue.toFixed(2), numeric: true },
                  { header: "Avg rating", value: (row) => (row.avgRating > 0 ? row.avgRating.toFixed(1) : ""), numeric: true },
                ],
              }}
            >
              <BarChart
                rows={(state.categories ?? []).map((row) => ({
                  label: row.category,
                  value: row.revenue,
                  caption: `${row.orders} order${row.orders === 1 ? "" : "s"}${
                    row.avgRating > 0 ? `, rated ${row.avgRating.toFixed(1)}` : ""
                  }`,
                }))}
                orientation="horizontal"
                formatValue={(value) => formatCurrency(Math.round(value))}
                formatTick={formatCompactGhs}
                emptyMessage="No category has recorded revenue yet."
              />
            </InsightCard>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <ChartCard
              title="Catalog health"
              description="How much of the catalog is sellable right now."
            >
              {state.products ? (
                <StatusBar
                  totalLabel="products listed"
                  segments={[
                    {
                      label: "In stock",
                      value: Math.max(
                        state.products.totalProducts -
                          state.products.lowStockCount -
                          state.products.outOfStockCount,
                        0,
                      ),
                      tone: "good",
                      icon: CheckCircle2,
                    },
                    {
                      label: "Low stock",
                      value: state.products.lowStockCount,
                      tone: "warning",
                      icon: AlertTriangle,
                    },
                    {
                      label: "Out of stock",
                      value: state.products.outOfStockCount,
                      tone: "critical",
                      icon: PackageX,
                    },
                  ]}
                />
              ) : (
                <p className="px-2 py-6 text-center text-sm text-textMuted">
                  Catalog metrics are unavailable right now.
                </p>
              )}
            </ChartCard>

            <InsightCard
              className="xl:col-span-2"
              title="Best-selling products"
              description="By revenue, all time."
              table={{
                filename: "odos-best-selling-products.csv",
                rows: state.products?.topProducts ?? [],
                columns: [
                  { header: "Product", value: (row) => row.title },
                  { header: "Units sold", value: (row) => row.sales, numeric: true },
                  { header: "Revenue (GHS)", value: (row) => row.revenue.toFixed(2), numeric: true },
                ],
              }}
            >
              <RankedBars
                rows={(state.products?.topProducts ?? []).map((product) => ({
                  id: product.id,
                  label: product.title,
                  caption: `${product.sales} sold`,
                  value: product.revenue,
                  valueLabel: formatCurrency(Math.round(product.revenue)),
                }))}
                emptyMessage="No product has recorded a sale yet."
              />
            </InsightCard>
          </div>
        </FindingSection>

        {/* ---------------------------------------------------------------- */}
        {payments || finance ? (
          <FindingSection
            id="payments"
            kicker="Payments and refunds"
            finding={paymentFinding}
            context="Payment attempts in the period, and where the money stands overall."
            action={
              <Button variant="secondary" onClick={() => navigate("/finance/full")}>
                Open finance
              </Button>
            }
          >
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
              {payments ? (
                <InsightCard
                  title="Payment attempts"
                  description={`${payments.total} attempts in the last ${rangeDays} days, by outcome.`}
                  info={DEFINITIONS.failure}
                  table={{
                    filename: `odos-payment-outcomes-${rangeDays}d.csv`,
                    rows: payments.byStatus,
                    columns: [
                      { header: "Outcome", value: (row) => labelForStatus(row.status) },
                      { header: "Attempts", value: (row) => row.count, numeric: true },
                      { header: "Amount (GHS)", value: (row) => row.amount.toFixed(2), numeric: true },
                    ],
                  }}
                >
                  <RankedBars
                    rows={payments.byStatus.map((row) => ({
                      id: row.status,
                      label: labelForStatus(row.status),
                      caption: formatCurrency(Math.round(row.amount)),
                      value: row.count,
                      valueLabel: String(row.count),
                    }))}
                    emptyMessage="No payment attempts in this period."
                  />
                </InsightCard>
              ) : null}
              {finance ? (
                <div className={payments ? "kpi-strip xl:col-span-2" : "kpi-strip xl:col-span-3"}>
                  <TrendStat label="Held for vendors" info="Money owed to vendors that has not been paid out yet." value={formatCurrency(Math.round(finance.vendorLiabilityBalance))} />
                  <TrendStat label="Refunded" info="All money sent back to customers, all time." value={formatCurrency(Math.round(finance.refundedTotal))} />
                  <TrendStat label="Paid out to vendors" info="Withdrawals transferred to vendors, all time." value={formatCurrency(Math.round(finance.totalPayoutsSent))} />
                  <TrendStat label="Payouts waiting" info="Withdrawal requests not yet transferred (pending plus approved)." value={formatCurrency(Math.round(finance.pendingWithdrawalTotal + finance.approvedWithdrawalTotal))} />
                  <TrendStat label="Processor fees" info="Fees the payment provider kept, all time." value={formatCurrency(Math.round(finance.processorFeeTotal))} />
                  <TrendStat label="Balance" info="Money ODOS currently holds across all accounts in the platform ledger." value={formatCurrency(Math.round(finance.currentBalance))} />
                </div>
              ) : null}
            </div>
          </FindingSection>
        ) : null}

        {/* ---------------------------------------------------------------- */}
        {state.promo ? (
          <FindingSection
            id="promotions"
            kicker="Promotions"
            finding={promoFinding}
            context={`Vouchers, banners and campaigns, last ${state.promo.days} days.`}
            action={
              <Button variant="secondary" onClick={() => navigate("/promo-analytics/full")}>
                Promo performance
              </Button>
            }
          >
            <InsightCard
              title="By channel"
              description="Views, taps and orders from each kind of promotion."
              info="Views: times shoppers saw it. Taps: times they opened it. Orders: orders that used it. Rates are taps per view and orders per tap."
              table={{
                filename: `odos-promotions-${state.promo.days}d.csv`,
                rows: state.promo.channels,
                columns: [
                  { header: "Channel", value: (row) => channelLabel(row.entityType) },
                  { header: "Tracked", value: (row) => row.trackedEntities, numeric: true },
                  { header: "Views", value: (row) => row.impressions, numeric: true },
                  { header: "Taps", value: (row) => row.clicks, numeric: true },
                  { header: "Orders", value: (row) => row.conversions, numeric: true },
                ],
              }}
            >
              <div className="relative overflow-x-auto px-2">
                <table className="min-w-full text-[13.5px]">
                  <thead>
                    <tr className="border-b border-line text-[12.5px] text-textMuted">
                      <th scope="col" className="py-2 pr-4 text-left font-medium">Channel</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Tracked</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Views</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Taps</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Orders</th>
                      <th scope="col" className="py-2 pl-3 text-right font-medium">Taps per view</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-lineSoft">
                    {state.promo.channels.map((channel) => (
                      <tr key={channel.entityType}>
                        <td className="py-2 pr-4 text-ink">{channelLabel(channel.entityType)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{channel.trackedEntities}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{channel.impressions}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{channel.clicks}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{channel.conversions}</td>
                        <td className="py-2 pl-3 text-right tabular-nums">
                          {channel.impressions > 0 ? formatPercent(channel.clicks / channel.impressions, 1) : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-[13px] text-ink2">
                  {state.promo.totalRedemptions} redemption{state.promo.totalRedemptions === 1 ? "" : "s"},{" "}
                  {formatCurrency(Math.round(state.promo.totalDiscountGiven))} given in discounts.
                  {topPromo ? ` Most seen: ${topPromo.entityLabel} (${topPromo.impressions} views).` : ""}
                </p>
              </div>
            </InsightCard>
          </FindingSection>
        ) : null}

      </UpdatingRegion>

      <SectionCard
        compact
        title="Latest marketplace orders"
        description="Most recent orders"
        action={
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              onClick={() =>
                exportCsv("odos-latest-orders.csv", dashboard.recentOrders, [
                  { header: "Order", value: (order) => order.orderNumber },
                  { header: "Customer", value: (order) => order.customerName },
                  { header: "Store", value: (order) => order.storeName },
                  { header: "Status", value: (order) => labelForStatus(order.status) },
                  { header: "Payment", value: (order) => labelForStatus(order.paymentStatus) },
                  { header: "Amount (GHS)", value: (order) => order.totalAmount.toFixed(2) },
                  { header: "Placed", value: (order) => order.createdAt },
                ])
              }
            >
              Export CSV
            </Button>
            <Button variant="ghost" onClick={() => navigate("/orders/full")}>
              View all orders
            </Button>
          </div>
        }
        bodyClassName="p-0"
      >
        <DataTable<Order>
          compact
          columns={[
            {
              key: "order",
              header: "Order",
              render: (order) => (
                <div>
                  <p className="font-medium text-textStrong">{order.orderNumber}</p>
                  <p className="text-xs text-textMuted">{order.customerName}</p>
                </div>
              ),
            },
            {
              key: "store",
              header: "Store",
              render: (order) => (
                <p className="line-clamp-1 text-sm text-textMuted">{order.storeName}</p>
              ),
            },
            {
              key: "status",
              header: "Status",
              render: (order) => (
                <div className="flex flex-wrap gap-1">
                  <StatePill label={labelForStatus(order.status)} tone={toneForStatus(order.status)} />
                  <StatePill label={labelForStatus(order.paymentStatus)} tone={toneForStatus(order.paymentStatus)} />
                </div>
              ),
            },
            {
              key: "amount",
              header: "Amount",
              className: "text-right",
              render: (order) => (
                <span className="font-semibold tabular-nums text-textStrong">
                  {formatCurrency(order.totalAmount)}
                </span>
              ),
            },
          ]}
          data={dashboard.recentOrders}
          keyExtractor={(order) => order.id}
        />
      </SectionCard>
    </div>
  );
}

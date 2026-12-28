import {
  AlertTriangle,
  BarChart3,
  Bell,
  CircleDollarSign,
  MessageSquareMore,
  Package,
  RefreshCcw,
  RefreshCw,
  ShoppingCart,
  Store,
  UserCheck,
  Users,
  WalletCards,
  Wrench,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { LiveEventFeed } from "@/components/audit/LiveEventFeed";
import {
  getDashboardOverview,
  getSalesChart,
  getTopVendors,
  type SalesChart,
  type TopVendor,
} from "@/api/dashboardApi";
import { getVendorWithdrawalRequests } from "@/api/payoutsApi";
import { AdminPageIntro } from "@/components/admin/PageIntro";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";
import { ChartCard, ChartLegend, RangeControl, UpdatingRegion } from "@/components/charts/ChartCard";
import { RankedBars } from "@/components/charts/RankedBars";
import { TrendChart } from "@/components/charts/TrendChart";
import { MetricStat } from "@/components/directory/MetricStat";
import {
  DeltaText,
  FunnelBars,
  InsightCard,
  TrendStat,
} from "@/components/analytics/InsightKit";
import { MarketplaceHealth, TodayAtAGlance } from "@/components/dashboard/DashboardInsights";
import { useInsightData } from "@/components/dashboard/useInsightData";
import { CATEGORICAL, OVERFLOW_COLOR } from "@/components/charts/chartPalette";
import {
  dailySeries,
  guardedFinding,
  newVsReturning,
  orderFunnel,
  percentChange,
  periodPair,
  SHARE_MIN_ITEMS,
  totalsFor,
} from "@/utils/analyticsInsights";
import { DataTable } from "@/components/tables/DataTable";
import { AdminHeaderActions, HeaderActionButton } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import type {
  AdminVendorWithdrawalRequest,
  DashboardPayload,
  NotificationItem,
  Order,
  VendorApplication,
} from "@/types";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { formatMoney } from "@/utils/money";
import { labelForPaymentStatus } from "@/components/directory/statusTone";

const DASHBOARD_RANGES = [
  { value: 7, label: "7d" },
  { value: 30, label: "30d" },
  { value: 90, label: "90d" },
];

/** Axis ticks: GH₵6k rather than GH₵6,000, so the plot keeps its width. */
function formatCompactGhs(value: number) {
  if (Math.abs(value) >= 1000) {
    return `GH₵${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  }
  return `GH₵${Math.round(value)}`;
}

/** Axis/tooltip label for a daily bucket. */
function formatDashboardDay(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" }).format(parsed);
}

/**
 * The headline figures, each tagged with the module that entitles someone to
 * see it.
 *
 * Money is not general-interest information: a Vendor Manager has no business
 * reading platform GMV, and this row used to show it to every administrator
 * regardless of role. Order counts stay with "orders" for the same reason.
 */
const heroStats = [
  {
    key: "revenueToday",
    label: "Revenue today",
    icon: CircleDollarSign,
    hint: "Gross, all orders placed today",
    tone: "success" as const,
    route: "/finance/full",
    feature: "finance" as const,
  },
  {
    key: "ordersToday",
    label: "Orders today",
    icon: ShoppingCart,
    hint: "Orders placed today",
    tone: "default" as const,
    route: "/orders/full",
    feature: "orders" as const,
  },
  {
    key: "pendingOrders",
    label: "Pending orders",
    icon: Bell,
    hint: "Needs fulfillment attention",
    tone: "warning" as const,
    route: "/orders/full",
    feature: "orders" as const,
  },
  {
    key: "totalRevenue",
    label: "Lifetime revenue",
    icon: CircleDollarSign,
    hint: "All-time marketplace GMV",
    tone: "default" as const,
    route: "/finance/full",
    feature: "finance" as const,
  },
] as const;

const secondaryStats = [
  { key: "totalUsers", label: "Users", icon: Users, route: "/users/full" },
  { key: "totalVendors", label: "Vendors", icon: UserCheck, route: "/vendors/full" },
  { key: "totalStores", label: "Stores", icon: Store, route: "/stores/full" },
  { key: "totalProducts", label: "Products", icon: Package, route: "/products/full" },
] as const;

type FeedTab = "applications" | "activity" | "audit";

function formatStatValue(key: string, value: number) {
  if (key === "totalRevenue" || key === "revenueToday") {
    return formatCurrency(value);
  }
  return new Intl.NumberFormat("en-GH").format(value);
}

export function DashboardPage() {
  const { token } = useAdminAuth();
  const { canAccessRoute, canAccess } = useAdminPermissions();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [payoutRequests, setPayoutRequests] = useState<AdminVendorWithdrawalRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedTab, setFeedTab] = useState<FeedTab>("applications");
  const [rangeDays, setRangeDays] = useState(30);
  const [sales, setSales] = useState<SalesChart | null>(null);
  const [topVendors, setTopVendors] = useState<TopVendor[]>([]);
  const [chartsLoading, setChartsLoading] = useState(true);
  const chartsTicket = useRef(0);
  const { data: insight, reload: reloadInsight, rangeLoading: insightRangeLoading } = useInsightData(rangeDays);
  // Only the "Last N days" section depends on the period; switching it keeps
  // the rest of the page rendered and dims just that section while it loads.
  const periodBusy = chartsLoading || insightRangeLoading;

  const loadPeriodCharts = useCallback(async () => {
    if (!token) return;
    const ticket = ++chartsTicket.current;
    setChartsLoading(true);
    // Charts are supporting detail: if either call fails the dashboard still
    // renders, with an empty-state in the plot rather than an error page.
    const [nextSales, nextVendors] = await Promise.all([
      getSalesChart(token, rangeDays).catch(() => null),
      getTopVendors(token, { limit: 5, days: rangeDays }).catch(() => [] as TopVendor[]),
    ]);
    if (ticket !== chartsTicket.current) return;
    setSales(nextSales);
    setTopVendors(nextVendors);
    setChartsLoading(false);
  }, [rangeDays, token]);

  useEffect(() => {
    void loadPeriodCharts();
  }, [loadPeriodCharts]);

  const loadOverview = useCallback(
    async (background = false) => {
      if (!token) return;
      if (background) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      const partialErrors: string[] = [];
      let payload: DashboardPayload | null = null;
      let withdrawals: AdminVendorWithdrawalRequest[] = [];

      try {
        payload = await getDashboardOverview(token);
      } catch (loadError) {
        partialErrors.push(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load dashboard overview.",
        );
      }

      if (canAccess("payouts") || canAccess("finance")) {
        try {
          withdrawals = await getVendorWithdrawalRequests(token);
        } catch (loadError) {
          partialErrors.push(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load payout requests.",
          );
        }
      }

      if (payload) {
        setData(payload);
      }
      setPayoutRequests(withdrawals);

      if (!payload && partialErrors.length > 0) {
        setError(partialErrors[0]);
      } else if (payload) {
        setError(null);
      }

      setIsLoading(false);
      setIsRefreshing(false);
    },
    [canAccess, token],
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const payoutSummary = useMemo(() => {
    const pendingRequests = payoutRequests.filter((request) =>
      ["pending", "approved"].includes(request.status),
    );
    return {
      pendingCount: pendingRequests.length,
      pendingAmount: pendingRequests.reduce((sum, request) => sum + request.amount, 0),
      recent: payoutRequests.slice(0, 2),
    };
  }, [payoutRequests]);

  const attentionItems = useMemo(() => {
    if (!data) return [];
    const s = data.stats;
    const items = [
      {
        key: "orders",
        label: "Orders to fulfil",
        caption: "Placed, not yet confirmed",
        count: s.pendingOrders,
        route: "/orders/full?status=pending",
        icon: ShoppingCart,
        feature: "orders" as const,
      },
      {
        key: "applications",
        label: "Vendor applications",
        caption: "Waiting for a decision",
        count: s.pendingVendorApplications,
        route: "/vendor-applications/full?status=pending",
        icon: WalletCards,
        feature: "vendors" as const,
      },
      {
        key: "products",
        label: "Products to review",
        caption: "Hidden from shoppers until approved",
        count: s.pendingProducts,
        route: "/products/full?status=pending",
        icon: Package,
        feature: "products" as const,
      },
      {
        key: "returns",
        label: "Returns to decide",
        caption: "Customers waiting on an answer",
        count: s.openReturnRequests,
        route: "/returns/full?queue=open",
        icon: RefreshCcw,
        feature: "returns" as const,
      },
      {
        key: "support",
        label: "Support chats",
        caption: "Waiting on a reply from us",
        count: s.supportWaitingOnAdmin,
        route: "/support-chats/full?status=waiting_on_admin",
        icon: MessageSquareMore,
        feature: "support" as const,
      },
      {
        key: "flashSales",
        label: "Flash sale requests",
        caption: "Vendor prices to approve",
        count: s.pendingFlashSaleNominations,
        route: "/flash-sale-events/full?view=nominations",
        icon: Zap,
        feature: "promotions" as const,
      },
      {
        key: "serviceListings",
        label: "Services to review",
        caption: "Hidden from shoppers until approved",
        count: s.pendingServiceListings,
        route: "/services/full?view=listings&status=pending_review",
        icon: Wrench,
        feature: "services" as const,
      },
      {
        key: "serviceProviders",
        label: "Service providers",
        caption: "Applied to offer services",
        count: s.pendingServiceProviders,
        route: "/services/full?view=providers",
        icon: Wrench,
        feature: "services" as const,
      },
      {
        key: "stock",
        label: "Low stock",
        caption: "Products close to selling out",
        count: s.lowStockProducts,
        route: "/products/full?stock=low",
        icon: AlertTriangle,
        feature: "products" as const,
      },
      {
        key: "payouts",
        label: "Payouts to approve",
        caption:
          payoutSummary.pendingAmount > 0
            ? `${formatMoney(payoutSummary.pendingAmount)} requested`
            : "Vendor withdrawal requests",
        count: s.pendingWithdrawals || payoutSummary.pendingCount,
        route: "/payouts?status=pending",
        icon: WalletCards,
        feature: "payouts" as const,
      },
    ];
    // Every queue the operator can act on is listed; empty ones stay, muted,
    // so "clear" is visible information rather than a missing tile.
    return items.filter(
      (item) =>
        canAccess(item.feature) &&
        canAccessRoute(item.route.split("?")[0]),
    );
  }, [canAccess, canAccessRoute, data, payoutSummary.pendingCount, payoutSummary.pendingAmount]);

  const visibleHeroStats = useMemo(
    // Pending orders live in "Waiting on you" now, so the KPI row doesn't repeat them.
    () => heroStats.filter((item) => item.key !== "pendingOrders" && canAccess(item.feature)),
    [canAccess],
  );

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (error || !data) {
    return (
      <ErrorState
        description={error ?? "Dashboard data is unavailable."}
        onRetry={() => void loadOverview()}
      />
    );
  }

  const todayLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const pendingOrders = data.stats.pendingOrders;
  const pendingApplications = data.stats.pendingVendorApplications;
  const attentionTotal = attentionItems.reduce((sum, item) => sum + item.count, 0);
  const openQueues = attentionItems.filter((item) => item.count > 0);
  const clearQueues = attentionItems.filter((item) => item.count === 0);

  const showMoney = canAccess("finance");
  const orderRows = insight?.orders?.rows ?? null;
  const ordersTruncated = Boolean(insight?.orders?.truncated);
  const periods = periodPair(rangeDays, insight?.loadedAt ?? new Date());
  const periodLabel = `vs previous ${rangeDays} days`;
  const currentTotals = orderRows ? totalsFor(orderRows, periods.current.from, periods.current.to) : null;
  const previousTotals = orderRows ? totalsFor(orderRows, periods.previous.from, periods.previous.to) : null;
  // Comparisons need the whole previous window; a truncated list can't promise that.
  const canCompare = Boolean(orderRows && !ordersTruncated);
  const series = orderRows ? dailySeries(orderRows, rangeDays, insight?.loadedAt) : null;
  const spark = (key: "sales" | "orders") => {
    if (!series) return undefined;
    // At most ~30 points: a 90-day sparkline is summed into 3-day steps.
    const step = Math.max(1, Math.ceil(series.length / 30));
    const out: number[] = [];
    for (let index = 0; index < series.length; index += step) {
      out.push(series.slice(index, index + step).reduce((sum, point) => sum + point[key], 0));
    }
    return out;
  };
  const avgOrder = (totals: typeof currentTotals) =>
    totals && totals.sales > 0 ? totals.salesValue / totals.sales : 0;
  const customers =
    insight?.payments && !insight.payments.truncated
      ? {
          current: newVsReturning(insight.payments.rows, periods.current.from, periods.current.to).customers,
          previous: newVsReturning(insight.payments.rows, periods.previous.from, periods.previous.to).customers,
        }
      : null;
  const funnel = orderRows ? orderFunnel(orderRows, periods.current.from, periods.current.to) : null;
  const paidShare =
    funnel && funnel.stages[0].count > 0 ? Math.round((funnel.stages[1].count / funnel.stages[0].count) * 100) : null;
  const journeyGuard = guardedFinding({
    sample: funnel?.stages[0].count ?? 0,
    min: SHARE_MIN_ITEMS,
    neutral: "Order journey",
    finding: paidShare === null ? "Order journey" : `${paidShare}% of orders placed were paid for`,
  });
  const revenueTotal = series ? series.reduce((sum, point) => sum + point.sales, 0) : sales?.totalRevenue ?? 0;
  const previousRevenueTotal = series ? series.reduce((sum, point) => sum + point.previousSales, 0) : 0;

  return (
    <div className="space-y-4">
      <AdminPageIntro
        eyebrow="Overview"
        title="Dashboard"
        description={todayLabel}
        actions={
          <AdminHeaderActions>
            <HeaderActionButton
              variant="secondary"
              leftIcon={
                <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />
              }
              onClick={() => {
                void loadOverview(true);
                void loadPeriodCharts();
                void reloadInsight();
              }}
              disabled={isRefreshing}
            >
              Refresh
            </HeaderActionButton>
            {canAccessRoute("/analytics") ? (
              <HeaderActionButton
                variant="secondary"
                leftIcon={<BarChart3 className="size-4" />}
                onClick={() => navigate("/analytics/full")}
              >
                Analytics
              </HeaderActionButton>
            ) : null}
          </AdminHeaderActions>
        }
      />

      <TodayAtAGlance
        insight={insight}
        payoutRequests={payoutRequests}
        showMoney={showMoney}
        showPayouts={canAccess("payouts") || canAccess("finance")}
      />

      <section aria-labelledby="queue-rail-title">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 id="queue-rail-title" className="font-display text-base font-semibold text-ink">
            Waiting on you
          </h2>
          {openQueues.length > 0 ? (
            <span className="text-[13px] tabular-nums text-textMuted">
              {attentionTotal} item{attentionTotal === 1 ? "" : "s"} across {openQueues.length}{" "}
              {openQueues.length === 1 ? "queue" : "queues"}
            </span>
          ) : (
            <span className="text-[13px] text-textMuted">All queues are clear</span>
          )}
        </div>
        {openQueues.length > 0 ? (
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {openQueues.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.route)}
                className="group bg-surface px-4 py-3.5 text-left transition-colors hover:bg-surfaceMuted focus-visible:relative focus-visible:z-[1]"
              >
                <span className="flex items-center gap-2 text-[13px] font-medium text-ink">
                  <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                  {item.label}
                </span>
                <span className="figure mt-1 block text-[26px] font-semibold leading-[30px] text-ink">
                  {item.count}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-[18px] text-textMuted">
                  {item.caption}
                </span>
              </button>
            ))}
            {/* Fill the last row at each column count so the grid never shows a grey gap. */}
            {(
              [
                [2, "hidden min-[480px]:block lg:hidden"],
                [3, "hidden lg:block 2xl:hidden"],
                [4, "hidden 2xl:block"],
              ] as const
            ).flatMap(([columns, visibility]) =>
              Array.from({ length: (columns - (openQueues.length % columns)) % columns }).map((_, index) => (
                <div key={`pad-${columns}-${index}`} aria-hidden className={`bg-surface ${visibility}`} />
              )),
            )}
          </div>
        ) : null}
        {clearQueues.length > 0 ? (
          <p className="mt-2.5 text-[13px] leading-5 text-textMuted">
            Nothing waiting in{" "}
            {clearQueues.map((item, index) => (
              <span key={item.key}>
                <button
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="text-ink2 underline decoration-lineStrong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
                >
                  {item.label.charAt(0).toLowerCase() + item.label.slice(1)}
                </button>
                {index < clearQueues.length - 2 ? ", " : index === clearQueues.length - 2 ? " or " : ""}
              </span>
            ))}
            .
          </p>
        ) : null}
      </section>

      <MarketplaceHealth
        insight={insight}
        payoutRequests={payoutRequests}
        showPayouts={canAccess("payouts") || canAccess("finance")}
      />

      {/* Working lists come before analysis: these are what an admin acts on. */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <SectionCard
          compact
          className="xl:col-span-7"
          animationDelay={360}
          title="Recent orders"
          description="Latest transactions across the marketplace"
          action={
            <Button variant="ghost" onClick={() => navigate("/orders/full")}>
              View all
            </Button>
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
                    <p className="ref-id">{order.orderNumber}</p>
                    <p className="text-[12.5px] text-textMuted">{order.customerName}</p>
                  </div>
                ),
              },
              {
                key: "store",
                header: "Store",
                render: (order) => (
                  <div>
                    <p className="line-clamp-1">{order.storeName}</p>
                    <p className="text-[12.5px] text-textMuted">{formatDateTime(order.createdAt)}</p>
                  </div>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (order) => (
                  <div className="flex flex-col items-start gap-0.5">
                    <StatusBadge status={order.status} />
                    <span className="text-[12.5px] text-textMuted">
                      {labelForPaymentStatus(order.paymentStatus)}
                    </span>
                  </div>
                ),
              },
              {
                key: "amount",
                header: "Amount",
                className: "text-right",
                render: (order) => (
                  <div className="text-right tabular-nums">
                    {formatMoney(order.totalAmount)}
                  </div>
                ),
              },
            ]}
            data={data.recentOrders}
            keyExtractor={(order) => order.id}
          />
        </SectionCard>

        <div className="min-w-0 space-y-4 xl:col-span-5">
          {canAccess("payouts") || canAccess("finance") ? (
            <SectionCard
              compact
              animationDelay={420}
              title="Payout queue"
              description="Vendor withdrawal approvals"
              action={
                <Button variant="ghost" onClick={() => navigate("/payouts?status=pending")}>
                  Open queue
                </Button>
              }
              bodyClassName="p-0"
            >
              <p className="border-b border-lineSoft px-4 py-3 text-[13.5px] text-ink2">
                {payoutSummary.pendingCount > 0 ? (
                  <>
                    <span className="font-semibold text-ink">{payoutSummary.pendingCount}</span>{" "}
                    request{payoutSummary.pendingCount === 1 ? "" : "s"} awaiting action,{" "}
                    <span className="font-semibold tabular-nums text-ink">
                      {formatMoney(payoutSummary.pendingAmount)}
                    </span>{" "}
                    in total
                  </>
                ) : (
                  "No requests awaiting action."
                )}
              </p>

              {payoutSummary.recent.length === 0 ? (
                <p className="px-4 py-4 text-[13px] text-textMuted">
                  No withdrawal requests yet. They appear here when vendors cash out.
                </p>
              ) : (
                <ul className="divide-y divide-lineSoft">
                  {payoutSummary.recent.map((request) => (
                    <li key={request.id}>
                      <button
                        type="button"
                        onClick={() => navigate("/payouts?status=pending")}
                        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2.5 text-left transition-colors hover:bg-surfaceMuted"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] text-ink">{request.vendorName}</span>
                          <span className="block truncate text-[12.5px] text-textMuted">
                            {formatDateTime(request.createdAt)}
                          </span>
                        </span>
                        <span className="flex flex-col items-end gap-0.5">
                          <span className="text-[13.5px] tabular-nums text-ink">
                            {request.currency === "GHS" ? formatMoney(request.amount) : `${request.currency} ${request.amount.toFixed(2)}`}
                          </span>
                          <StatusBadge status={request.status} className="text-[12.5px]" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          ) : null}

          <SectionCard
            compact
            animationDelay={480}
            title="Operations feed"
            description="Reviews and marketplace signals"
            bodyClassName="p-0"
          >
            <div className="relative no-scrollbar flex gap-5 overflow-x-auto px-4 shadow-[inset_0_-1px_0_theme(colors.lineSoft)]" role="tablist">
              {(
                [
                  {
                    id: "applications" as const,
                    label: "Applications",
                    count: data.recentVendorApplications.length,
                  },
                  {
                    id: "activity" as const,
                    label: "Activity",
                    count: data.recentNotifications.length,
                  },
                  { id: "audit" as const, label: "Live audit", count: 0 },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={feedTab === tab.id}
                  onClick={() => setFeedTab(tab.id)}
                  className={
                    feedTab === tab.id
                      ? "inline-flex h-10 shrink-0 items-center gap-1.5 border-b-2 border-ink text-[13.5px] font-medium text-ink"
                      : "inline-flex h-10 shrink-0 items-center gap-1.5 border-b-2 border-transparent text-[13.5px] font-medium text-textMuted transition-colors hover:text-ink"
                  }
                >
                  {tab.label}
                  {tab.id !== "audit" ? (
                    <span className="text-[12.5px] font-normal tabular-nums">{tab.count}</span>
                  ) : null}
                </button>
              ))}
            </div>

            <div className="max-h-[260px] divide-y divide-lineSoft overflow-y-auto">
              {feedTab === "applications" ? (
                data.recentVendorApplications.length === 0 ? (
                  <p className="px-4 py-6 text-[13px] text-textMuted">No vendor applications in the queue.</p>
                ) : (
                  data.recentVendorApplications.map((application: VendorApplication) => (
                    <button
                      key={application.id}
                      type="button"
                      onClick={() => navigate("/vendor-applications/full")}
                      className="block w-full px-4 py-2.5 text-left transition-colors hover:bg-surfaceMuted"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] text-ink">
                            {application.businessName}
                          </p>
                          <p className="truncate text-[12.5px] text-textMuted">
                            {application.storeName}, {application.city}
                          </p>
                        </div>
                        <StatusBadge status={application.status} />
                      </div>
                    </button>
                  ))
                )
              ) : feedTab === "audit" ? (
                <LiveEventFeed compact />
              ) : data.recentNotifications.length === 0 ? (
                <p className="px-4 py-6 text-[13px] text-textMuted">No recent notifications.</p>
              ) : (
                data.recentNotifications.map((notification: NotificationItem) => (
                  <div
                    key={notification.id}
                    className="px-4 py-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] text-ink">
                          {notification.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-textMuted">
                          {notification.message}
                        </p>
                      </div>
                      <StatusBadge status={notification.read ? "active" : "unread"} />
                    </div>
                    <p className="mt-1 text-[12.5px] text-textMuted">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end border-t border-lineSoft px-2 py-1.5">
              <Button
                variant="ghost"
                onClick={() =>
                  navigate(
                    feedTab === "applications"
                      ? "/vendor-applications/full"
                      : feedTab === "audit"
                        ? "/audit"
                        : "/notifications/full",
                  )
                }
              >
                View all{" "}
                {feedTab === "applications"
                  ? "applications"
                  : feedTab === "audit"
                    ? "audit log"
                    : "notifications"}
              </Button>
            </div>
          </SectionCard>
        </div>
      </div>

      <section aria-labelledby="period-title" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
          <div>
            <h2 id="period-title" className="font-display text-base font-semibold text-ink">
              Last {rangeDays} days
            </h2>
            <p className="text-[13px] text-textMuted">
              {canCompare
                ? `Each figure is compared with the ${rangeDays} days before.`
                : "Totals for the period."}
            </p>
          </div>
          <RangeControl
            ariaLabel="Period for the figures and charts below"
            options={DASHBOARD_RANGES}
            value={rangeDays}
            onChange={setRangeDays}
            pending={periodBusy}
          />
        </div>

        <UpdatingRegion busy={periodBusy} className="space-y-3">
          {currentTotals && previousTotals ? (
            <div className="kpi-strip">
              {showMoney ? (
                <TrendStat
                  label="Confirmed sales"
                  info="Value of orders the store has accepted (confirmed, packing, ready, out for delivery or delivered). Unpaid, unaccepted and cancelled orders are not counted. Same rule as the vendor dashboard."
                  value={formatCurrency(Math.round(currentTotals.salesValue))}
                  spark={spark("sales")}
                  delta={
                    canCompare ? (
                      <DeltaText
                        percent={percentChange(currentTotals.salesValue, previousTotals.salesValue)}
                        label={periodLabel}
                        emptyLabel={`None in the previous ${rangeDays} days`}
                      />
                    ) : undefined
                  }
                />
              ) : null}
              <TrendStat
                label="Orders placed"
                info="Every checkout that created an order in the period, whether or not it was paid or fulfilled."
                value={new Intl.NumberFormat("en-GH").format(currentTotals.placed)}
                spark={spark("orders")}
                delta={
                  canCompare ? (
                    <DeltaText
                      percent={percentChange(currentTotals.placed, previousTotals.placed)}
                      label={periodLabel}
                      emptyLabel={`None in the previous ${rangeDays} days`}
                    />
                  ) : undefined
                }
                footnote={`${currentTotals.paid} paid`}
              />
              {showMoney ? (
                <TrendStat
                  label="Average sale"
                  info="Confirmed sales divided by the number of confirmed orders. A rise is not good or bad by itself, so the change is shown in plain ink."
                  value={formatCurrency(Math.round(avgOrder(currentTotals)))}
                  delta={
                    canCompare ? (
                      <DeltaText
                        percent={percentChange(avgOrder(currentTotals), avgOrder(previousTotals))}
                        label={periodLabel}
                        upIsGood={null}
                        emptyLabel={`No sales in the previous ${rangeDays} days`}
                      />
                    ) : undefined
                  }
                  footnote={`${currentTotals.sales} confirmed order${currentTotals.sales === 1 ? "" : "s"}`}
                />
              ) : null}
              {customers ? (
                <TrendStat
                  label="Paying customers"
                  info="Distinct customers with at least one successful payment in the period."
                  value={String(customers.current)}
                  delta={
                    <DeltaText
                      percent={percentChange(customers.current, customers.previous)}
                      label={periodLabel}
                      emptyLabel={`None in the previous ${rangeDays} days`}
                    />
                  }
                />
              ) : null}
              {visibleHeroStats
                .filter((item) => item.key === "totalRevenue")
                .map((item) => (
                  <TrendStat
                    key={item.key}
                    label={item.label}
                    info="Value of every order ever placed on ODOS (gross merchandise value), before refunds and fees."
                    value={formatStatValue(item.key, data.stats[item.key])}
                    footnote={item.hint}
                  />
                ))}
            </div>
          ) : (
            <div className="kpi-strip">
              {visibleHeroStats.map((item, index) => (
                <MetricStat
                  key={item.key}
                  label={item.label}
                  value={formatStatValue(item.key, data.stats[item.key])}
                  caption={item.hint}
                  icon={item.icon}
                  tone={item.tone}
                  animationDelay={60 + index * 50}
                />
              ))}
            </div>
          )}
          {ordersTruncated ? (
            <p className="text-[12.5px] text-textMuted">
              Figures cover the newest 2,000 orders only, so comparisons are hidden.
            </p>
          ) : null}

          <div className="flex flex-wrap gap-x-5 gap-y-1 px-1">
            {secondaryStats.map((item) => (
              <StatCard
                key={item.key}
                variant="compact"
                label={item.label}
                value={formatStatValue(item.key, data.stats[item.key])}
                icon={item.icon}
                onClick={() => canAccessRoute(item.route) && navigate(item.route)}
              />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <ChartCard
              className="xl:col-span-2"
              title={
                series
                  ? `${formatCurrency(Math.round(revenueTotal))} in confirmed sales${
                      canCompare && previousRevenueTotal > 0
                        ? `, ${revenueTotal >= previousRevenueTotal ? "up" : "down"} from ${formatCurrency(Math.round(previousRevenueTotal))}`
                        : ""
                    }`
                  : sales
                    ? `${formatCurrency(Math.round(sales.totalRevenue))} paid and delivered in ${rangeDays} days`
                    : "Revenue"
              }
              description={
                series
                  ? `Confirmed sales per day${canCompare ? `, with the previous ${rangeDays} days as a grey line` : ""}.`
                  : "Revenue from paid and delivered orders, per day."
              }
              animationDelay={340}
              legend={
                series && canCompare ? (
                  <ChartLegend
                    items={[
                      { label: `Last ${rangeDays} days`, color: CATEGORICAL[0] },
                      { label: `Previous ${rangeDays} days`, color: OVERFLOW_COLOR, shape: "line" },
                    ]}
                  />
                ) : undefined
              }
            >
              {series ? (
                <TrendChart
                  data={series}
                  xKey="date"
                  series={[{ key: "sales", label: "Confirmed sales", colorIndex: 0 }]}
                  ghost={canCompare ? { key: "previousSales", label: "Previous period", dateKey: "previousDate" } : undefined}
                  formatValue={(value) => formatCurrency(Math.round(value))}
                  formatTick={formatCompactGhs}
                  formatX={formatDashboardDay}
                  height={300}
                  emptyMessage="No confirmed sales in this period or the one before."
                />
              ) : (
                <TrendChart
                  data={sales?.data ?? []}
                  xKey="date"
                  series={[{ key: "revenue", label: "Revenue", colorIndex: 0 }]}
                  formatValue={(value) => formatCurrency(Math.round(value))}
                  formatTick={formatCompactGhs}
                  formatX={formatDashboardDay}
                  fillDays={rangeDays}
                  height={300}
                  emptyMessage="No paid orders in this period yet."
                />
              )}
            </ChartCard>

            <ChartCard
              title="Top stores"
              description={`By gross merchandise value, last ${rangeDays} days.`}
              animationDelay={380}
            >
              <RankedBars
                rows={topVendors.map((vendor) => ({
                  id: vendor.storeId,
                  label: vendor.storeName,
                  caption: `${vendor.orders} order${vendor.orders === 1 ? "" : "s"}`,
                  value: vendor.gmv,
                  valueLabel: formatCurrency(Math.round(vendor.gmv)),
                }))}
                emptyMessage="No store has recorded a paid order in this period."
              />
            </ChartCard>
          </div>

          {/* Busy-times heatmap lives on /analytics only: it is a staffing
              question, not a morning one. */}
          {funnel ? (
            <div className="grid gap-4">
              <InsightCard
                title={
                  journeyGuard.title
                }
                description={`What happened to the ${funnel.stages[0].count} orders placed in the last ${rangeDays} days.`}
                table={{
                  filename: `odos-order-funnel-${rangeDays}d.csv`,
                  rows: funnel.stages,
                  columns: [
                    { header: "Step", value: (row) => row.label },
                    { header: "Orders", value: (row) => row.count, numeric: true },
                    {
                      header: "Share of placed",
                      value: (row) =>
                        funnel.stages[0].count > 0 ? `${Math.round((row.count / funnel.stages[0].count) * 100)}%` : "0%",
                      numeric: true,
                    },
                  ],
                }}
              >
                <FunnelBars
                  stages={funnel.stages}
                  note={
                    <>
                      Based on each order's current status.
                      {funnel.cancelled > 0 ? ` ${funnel.cancelled} cancelled.` : ""}{" "}
                      <button
                        type="button"
                        onClick={() => navigate("/orders/full")}
                        className="text-ink2 underline decoration-lineStrong underline-offset-4 hover:text-ink"
                      >
                        Open orders
                      </button>
                    </>
                  }
                />
              </InsightCard>
            </div>
          ) : null}
        </UpdatingRegion>
      </section>

    </div>
  );
}

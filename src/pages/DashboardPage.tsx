import {
  AlertTriangle,
  ArrowRight,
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
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { ChartCard, ChartLegend, RangeControl } from "@/components/charts/ChartCard";
import { CATEGORICAL } from "@/components/charts/chartPalette";
import { RankedBars } from "@/components/charts/RankedBars";
import { TrendChart } from "@/components/charts/TrendChart";
import { MetricStat } from "@/components/directory/MetricStat";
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
    hint: "Gross revenue since midnight UTC",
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

      // Charts are supporting detail: if either call fails the dashboard still
      // renders, with an empty-state in the plot rather than an error page.
      void getSalesChart(token, rangeDays)
        .then(setSales)
        .catch(() => setSales(null));
      void getTopVendors(token, { limit: 5, days: rangeDays })
        .then(setTopVendors)
        .catch(() => setTopVendors([]));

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
    [canAccess, rangeDays, token],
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
        key: "applications",
        label: "Vendor applications",
        count: s.pendingVendorApplications,
        route: "/vendor-applications/full?status=pending",
        icon: WalletCards,
        feature: "vendors" as const,
      },
      {
        key: "products",
        label: "Products awaiting review",
        count: s.pendingProducts,
        route: "/products/full?status=pending",
        icon: Package,
        feature: "products" as const,
      },
      {
        key: "returns",
        label: "Open returns",
        count: s.openReturnRequests,
        route: "/returns/full?queue=open",
        icon: RefreshCcw,
        feature: "returns" as const,
      },
      {
        key: "support",
        label: "Support waiting on admin",
        count: s.supportWaitingOnAdmin,
        route: "/support-chats/full?status=waiting_on_admin",
        icon: MessageSquareMore,
        feature: "support" as const,
      },
      {
        key: "stock",
        label: "Low-stock products",
        count: s.lowStockProducts,
        route: "/products/full?stock=low",
        icon: AlertTriangle,
        feature: "products" as const,
      },
      {
        key: "payouts",
        label: "Payout queue",
        count: s.pendingWithdrawals || payoutSummary.pendingCount,
        route: "/payouts?status=pending",
        icon: WalletCards,
        feature: "payouts" as const,
      },
    ];
    return items.filter(
      (item) =>
        item.count > 0 &&
        canAccess(item.feature) &&
        canAccessRoute(item.route.split("?")[0]),
    );
  }, [canAccess, canAccessRoute, data, payoutSummary.pendingCount]);

  const visibleHeroStats = useMemo(
    () => heroStats.filter((item) => canAccess(item.feature)),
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

  const pendingOrders = data.stats.pendingOrders;
  const pendingApplications = data.stats.pendingVendorApplications;
  const attentionTotal = attentionItems.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="space-y-4">
      <AdminPageIntro
        eyebrow="Overview"
        title="Dashboard"
        description={
          attentionTotal > 0
            ? `${attentionTotal} item${attentionTotal === 1 ? "" : "s"} in your queues · ${pendingOrders} pending order${pendingOrders === 1 ? "" : "s"} · ${data.stats.ordersToday} today`
            : pendingOrders > 0 || pendingApplications > 0
              ? `${pendingOrders} pending order${pendingOrders === 1 ? "" : "s"} · ${pendingApplications} vendor application${pendingApplications === 1 ? "" : "s"} to review`
              : "Nothing urgent in the queues right now."
        }
        actions={
          <AdminHeaderActions>
            <HeaderActionButton
              variant="secondary"
              leftIcon={
                <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />
              }
              onClick={() => void loadOverview(true)}
              disabled={isRefreshing}
            >
              Refresh
            </HeaderActionButton>
            {canAccessRoute("/analytics") ? (
              <HeaderActionButton
                leftIcon={<ArrowRight className="size-4" />}
                onClick={() => navigate("/analytics/full")}
              >
                Analytics
              </HeaderActionButton>
            ) : null}
          </AdminHeaderActions>
        }
      />

      {attentionItems.length > 0 ? (
        <SectionCard
          compact
          animationDelay={40}
          title="Needs attention"
          description="Queues that block customers, vendors, or cash-out"
        >
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {attentionItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="flex items-center gap-3 rounded-xl border border-warning/25 bg-warning/[0.07] px-3.5 py-3 text-left transition hover:border-warning/40 hover:bg-warning/[0.12]"
                >
                  <span className="flex size-9 items-center justify-center rounded-xl bg-warning/15 text-warning">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-textStrong">
                      {item.label}
                    </span>
                    <span className="block text-xs text-textMuted">Open queue</span>
                  </span>
                  <span className="text-lg font-semibold tabular-nums text-textStrong">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </SectionCard>
      ) : null}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-card border border-line bg-line">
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

      <div
        className="animate-fade-up opacity-0 rounded-2xl border border-line bg-surfaceMuted p-2"
        style={{ animationDelay: "280ms" }}
      >
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {secondaryStats.map((item, index) => (
            <StatCard
              key={item.key}
              variant="compact"
              label={item.label}
              value={formatStatValue(item.key, data.stats[item.key])}
              icon={item.icon}
              animationDelay={300 + index * 40}
              onClick={() => canAccessRoute(item.route) && navigate(item.route)}
            />
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Revenue"
          description="Paid and delivered orders per day."
          animationDelay={340}
          control={
            <RangeControl
              ariaLabel="Revenue period"
              options={DASHBOARD_RANGES}
              value={rangeDays}
              onChange={setRangeDays}
            />
          }
          legend={
            sales ? (
              <ChartLegend
                items={[
                  {
                    label: "Revenue",
                    color: CATEGORICAL[0],
                    value: formatCurrency(Math.round(sales.totalRevenue)),
                  },
                ]}
              />
            ) : undefined
          }
        >
          <TrendChart
            data={sales?.data ?? []}
            xKey="date"
            series={[{ key: "revenue", label: "Revenue", colorIndex: 0 }]}
            formatValue={(value) => formatCurrency(Math.round(value))}
            formatTick={formatCompactGhs}
            formatX={formatDashboardDay}
            height={300}
            emptyMessage="No paid orders in this period yet."
          />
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

      <div className="grid gap-4 xl:grid-cols-12">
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
                    <p className="font-medium">{order.orderNumber}</p>
                    <p className="text-xs text-textMuted">{order.customerName}</p>
                  </div>
                ),
              },
              {
                key: "store",
                header: "Store",
                render: (order) => (
                  <div>
                    <p className="line-clamp-1">{order.storeName}</p>
                    <p className="text-xs text-textMuted">{formatDateTime(order.createdAt)}</p>
                  </div>
                ),
              },
              {
                key: "status",
                header: "Status",
                render: (order) => (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={order.status} />
                    <StatusBadge status={order.paymentStatus} />
                  </div>
                ),
              },
              {
                key: "amount",
                header: "Amount",
                className: "text-right",
                render: (order) => (
                  <div className="text-right font-medium tabular-nums">
                    {formatCurrency(order.totalAmount)}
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
                <Button
                  variant="ghost"
                  leftIcon={<ArrowRight className="size-4" />}
                  onClick={() => navigate("/payouts?status=pending")}
                >
                  Open queue
                </Button>
              }
            >
              <div
                className={
                  payoutSummary.pendingCount > 0
                    ? "rounded-xl border border-warning/30 bg-warning/[0.08] px-3.5 py-3"
                    : "rounded-xl border border-line bg-surfaceMuted px-3.5 py-3"
                }
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium tracking-[0.14em] text-textMuted">
                      Awaiting action
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-textStrong">
                      {payoutSummary.pendingCount}{" "}
                      <span className="text-sm font-normal text-textMuted">requests</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-textMuted">Value</p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-textStrong">
                      {formatCurrency(payoutSummary.pendingAmount)}
                    </p>
                  </div>
                </div>
              </div>

              {payoutSummary.recent.length === 0 ? (
                <p className="mt-3 text-xs leading-5 text-textMuted">
                  No withdrawal requests yet. They will appear here when vendors cash out.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {payoutSummary.recent.map((request) => (
                    <button
                      key={request.id}
                      type="button"
                      onClick={() => navigate("/payouts?status=pending")}
                      className="group w-full rounded-xl border border-line bg-surfaceMuted px-3 py-2.5 text-left transition hover:border-accent/30 hover:bg-surfaceMuted"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-textStrong">
                            {request.vendorName}
                          </p>
                          <p className="truncate text-xs text-textMuted">
                            {request.currency} {request.amount.toFixed(2)} ·{" "}
                            {formatDateTime(request.createdAt)}
                          </p>
                        </div>
                        <StatusBadge status={request.status} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </SectionCard>
          ) : null}

          <SectionCard
            compact
            animationDelay={480}
            title="Operations feed"
            description="Reviews and marketplace signals"
            bodyClassName="pt-3"
          >
            <div className="mb-3 flex gap-1 rounded-xl border border-line bg-surfaceMuted p-1">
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
                  onClick={() => setFeedTab(tab.id)}
                  className={
                    feedTab === tab.id
                      ? "flex-1 rounded-lg bg-accent/15 px-3 py-2 text-xs font-semibold text-accent transition"
                      : "flex-1 rounded-lg px-3 py-2 text-xs font-medium text-textMuted transition hover:bg-surfaceMuted hover:text-textStrong"
                  }
                >
                  {tab.label}
                  <span className="ml-1.5 tabular-nums opacity-70">({tab.count})</span>
                </button>
              ))}
            </div>

            <div className="max-h-[240px] space-y-2 overflow-y-auto pr-1">
              {feedTab === "applications" ? (
                data.recentVendorApplications.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-textMuted">
                    No vendor applications in the queue.
                  </p>
                ) : (
                  data.recentVendorApplications.map((application: VendorApplication) => (
                    <button
                      key={application.id}
                      type="button"
                      onClick={() => navigate("/vendor-applications/full")}
                      className="w-full rounded-xl border border-line bg-surfaceMuted px-3 py-2.5 text-left transition hover:border-accent/25 hover:bg-surfaceMuted"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-textStrong">
                            {application.businessName}
                          </p>
                          <p className="truncate text-xs text-textMuted">
                            {application.storeName} · {application.city}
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
                <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-textMuted">
                  No recent notifications.
                </p>
              ) : (
                data.recentNotifications.map((notification: NotificationItem) => (
                  <div
                    key={notification.id}
                    className="rounded-xl border border-line bg-surfaceMuted px-3 py-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-textStrong">
                          {notification.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-textMuted">
                          {notification.message}
                        </p>
                      </div>
                      <StatusBadge status={notification.read ? "active" : "unread"} />
                    </div>
                    <p className="mt-1.5 text-[11px] text-textMuted">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="mt-3 flex justify-end">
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
    </div>
  );
}

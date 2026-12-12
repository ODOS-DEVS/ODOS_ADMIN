import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { getDashboardOverview, getSalesChart, getTopVendors } from "@/api/dashboardApi";
import type { SalesChart, TopVendor } from "@/api/dashboardApi";
import { getFinanceOverview, getPaymentTransactionsPage } from "@/api/financeApi";
import { getPendingProducts } from "@/api/productsApi";
import { listEventLogs, type SystemEventLog } from "@/api/auditApi";
import { humanizeAuditAction, humanizeActorLabel } from "@/utils/auditEvents";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import type { AdminFinanceOverview, DashboardPayload, Product } from "@/types";
import {
  describeStores,
  findOrderProblems,
  summariseTodaysMoney,
  type OrderProblem,
  type TodaysMoney,
} from "@/utils/dashboardModel";
import {
  formatAgeLong,
  formatMoney,
  formatMoneyCompact,
  formatShortDateTime,
} from "@/utils/format";

type Loaded = {
  overview: DashboardPayload | null;
  finance: AdminFinanceOverview | null;
  chart: SalesChart | null;
  topStores: TopVendor[];
  pendingProducts: Product[];
  today: TodaysMoney | null;
  activity: SystemEventLog[];
};

const EMPTY: Loaded = {
  overview: null,
  finance: null,
  chart: null,
  topStores: [],
  pendingProducts: [],
  today: null,
  activity: [],
};

/** One row of the "Waiting on you" queue list. */
function QueueRow({
  count,
  title,
  detail,
  age,
  action,
}: {
  count: number;
  title: string;
  detail: string;
  age?: string;
  action?: { label: string; to: string };
}) {
  const isClear = count === 0;
  return (
    <div className="flex h-[60px] items-center gap-4 border-b border-lineSoft px-4 last:border-b-0">
      <span
        className={`w-11 shrink-0 text-queue tabular-nums ${
          isClear ? "text-textSubtle" : "text-textStrong"
        }`}
      >
        {count}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body text-textStrong">{title}</span>
        <span className="block truncate text-label text-textMuted">{detail}</span>
      </span>
      <span className="hidden w-24 shrink-0 text-label text-textMuted sm:block">{age ?? "—"}</span>
      <span className="w-16 shrink-0 text-right">
        {action && !isClear ? (
          <Link
            to={action.to}
            className="text-label text-textMuted transition hover:text-textStrong"
          >
            {action.label} <span aria-hidden>→</span>
          </Link>
        ) : null}
      </span>
    </div>
  );
}

function MoneyFigure({
  label,
  value,
  note,
  noteTone = "muted",
}: {
  label: string;
  value: string;
  note: string;
  noteTone?: "muted" | "danger";
}) {
  return (
    <div>
      <p className="text-label text-textMuted">{label}</p>
      <p className="mt-0.5 text-kpi text-textStrong">{value}</p>
      <p
        className={`mt-1 text-label ${
          noteTone === "danger" ? "text-danger-text" : "text-textSubtle"
        }`}
      >
        {note}
      </p>
    </div>
  );
}

/**
 * One bar per day across the whole window, drawn as plain elements.
 *
 * recharts is already a 384kB chunk on the analytics pages; a bar per day
 * with no axes, tooltip or legend does not need it, and the dashboard should
 * not pull a charting library to draw thirty rectangles.
 *
 * The endpoint returns only the days that had orders, so the series is
 * re-expanded over every day in the period first. Drawing the sparse rows
 * alone would space thirteen bars evenly across a month and quietly imply
 * business on seventeen days that had none.
 */
function expandDays(data: SalesChart["data"], days: number) {
  const byDate = new Map(data.map((point) => [point.date.slice(0, 10), point.orders]));
  const out: Array<{ key: string; date: Date; orders: number }> = [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));

  for (let index = 0; index < days; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = date.toISOString().slice(0, 10);
    out.push({ key, date, orders: byDate.get(key) ?? 0 });
  }
  return out;
}

const DAY_LABEL = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

function Bars({ data, days }: { data: SalesChart["data"]; days: number }) {
  const series = expandDays(data, days);
  const peak = Math.max(1, ...series.map((point) => point.orders));

  return (
    <>
      <div className="flex h-[90px] items-end gap-[2px]">
        {series.map((point) => (
          <span
            key={point.key}
            title={`${DAY_LABEL.format(point.date)}: ${point.orders} order${
              point.orders === 1 ? "" : "s"
            }`}
            style={{ height: `${Math.max(2, (point.orders / peak) * 100)}%` }}
            className={`min-w-0 flex-1 rounded-[1px] ${
              point.orders > 0 ? "bg-ink" : "bg-lineSoft"
            }`}
          />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-label text-textSubtle">
        <span>{DAY_LABEL.format(series[0].date)}</span>
        <span>{DAY_LABEL.format(series[series.length - 1].date)}</span>
      </div>
    </>
  );
}

export function DashboardPage() {
  const { token } = useAdminAuth();
  const { canAccess } = useAdminPermissions();
  const [data, setData] = useState<Loaded>(EMPTY);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    void (async () => {
      // allSettled, not all: a reader without finance permission still gets
      // the queues, and one slow endpoint does not blank the page.
      const [overview, finance, chart, topStores, pending, payments, activity] =
        await Promise.allSettled([
          getDashboardOverview(token),
          canAccess("finance") ? getFinanceOverview(token) : Promise.reject(new Error("skip")),
          getSalesChart(token, 30),
          getTopVendors(token, { limit: 4, days: 30 }),
          getPendingProducts(token),
          canAccess("finance")
            ? getPaymentTransactionsPage(token, { limit: 100 })
            : Promise.reject(new Error("skip")),
          canAccess("audit_log")
            ? listEventLogs(token, { limit: 4 })
            : Promise.reject(new Error("skip")),
        ]);

      if (cancelled) return;
      setData({
        overview: overview.status === "fulfilled" ? overview.value : null,
        finance: finance.status === "fulfilled" ? finance.value : null,
        chart: chart.status === "fulfilled" ? chart.value : null,
        topStores: topStores.status === "fulfilled" ? topStores.value : [],
        pendingProducts: pending.status === "fulfilled" ? pending.value : [],
        today: payments.status === "fulfilled" ? summariseTodaysMoney(payments.value.items) : null,
        activity: activity.status === "fulfilled" ? activity.value.items : [],
      });
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [token, canAccess]);

  const stats = data.overview?.stats;
  const problems: OrderProblem[] = useMemo(
    () => findOrderProblems(data.overview?.recentOrders ?? []),
    [data.overview],
  );

  const oldestPending = useMemo(() => {
    const dates = data.pendingProducts.map((product) => product.createdAt).sort();
    return dates[0] ?? null;
  }, [data.pendingProducts]);

  const oldestApplication = data.overview?.recentVendorApplications
    ?.filter((application) => application.status === "pending")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];

  const waiting = stats
    ? stats.pendingProducts +
      stats.pendingVendorApplications +
      stats.supportWaitingOnAdmin +
      stats.pendingWithdrawals
    : 0;

  const biggest = stats
    ? [
        { label: "Product review", value: stats.pendingProducts },
        { label: "Vendor applications", value: stats.pendingVendorApplications },
        { label: "Support", value: stats.supportWaitingOnAdmin },
        { label: "Payouts", value: stats.pendingWithdrawals },
      ].sort((a, b) => b.value - a.value)[0]
    : null;

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <span
          className="size-6 animate-spin rounded-full border-2 border-accent border-t-transparent"
          role="status"
          aria-label="Loading the dashboard"
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-h1 font-semibold text-textStrong">Dashboard</h1>
          <p className="mt-1 text-body text-textMuted">
            {waiting === 0
              ? "Nothing is waiting on an admin."
              : `${waiting} thing${waiting === 1 ? "" : "s"} ${
                  waiting === 1 ? "is" : "are"
                } waiting on an admin.${
                  biggest && biggest.value > 0 ? ` ${biggest.label} is the biggest backlog.` : ""
                }`}
          </p>
        </div>
        {waiting > 0 ? (
          <Link
            to="/review-queue"
            className="inline-flex h-8 shrink-0 items-center rounded-control bg-accent px-3 text-body font-medium text-accentForeground transition hover:bg-accent/90 sm:mt-2"
          >
            Open review queue
          </Link>
        ) : null}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,712fr)_minmax(0,420fr)]">
        <Panel title="Waiting on you" meta={`${waiting} item${waiting === 1 ? "" : "s"}`}>
          <QueueRow
            count={stats?.pendingProducts ?? 0}
            title="Products to review"
            detail={
              data.pendingProducts.length > 0
                ? describeStores(data.pendingProducts.map((product) => product.storeName))
                : "Nothing submitted"
            }
            age={oldestPending ? `Oldest ${formatAgeLong(oldestPending)}` : undefined}
            action={{ label: "Review", to: "/review-queue" }}
          />
          <QueueRow
            count={stats?.lowStockProducts ?? 0}
            title="Low-stock products"
            detail="Shoppers still see these"
            action={{ label: "View", to: "/products?view=low-stock" }}
          />
          <QueueRow
            count={stats?.pendingVendorApplications ?? 0}
            title={`Vendor application${stats?.pendingVendorApplications === 1 ? "" : "s"}`}
            detail={
              oldestApplication
                ? `${oldestApplication.businessName} · ${oldestApplication.city}`
                : "Nothing to review"
            }
            age={oldestApplication ? formatAgeLong(oldestApplication.createdAt) : undefined}
            action={{ label: "Review", to: "/review-queue/vendor-applications" }}
          />
          <QueueRow
            count={stats?.supportWaitingOnAdmin ?? 0}
            title={`Support thread${stats?.supportWaitingOnAdmin === 1 ? "" : "s"}`}
            detail="Waiting on an admin reply"
            action={{ label: "Reply", to: "/inbox" }}
          />
          <QueueRow
            count={stats?.pendingWithdrawals ?? 0}
            title="Payout requests"
            detail={
              (stats?.pendingWithdrawals ?? 0) === 0 ? "Nothing to approve" : "Waiting on approval"
            }
            action={{ label: "Review", to: "/payouts" }}
          />
        </Panel>

        <Panel
          title="Money"
          link={canAccess("finance") ? { label: "Finance", to: "/finance" } : undefined}
          bodyClassName="space-y-4 p-4"
        >
          {data.finance ? (
            <>
              <MoneyFigure
                label="Paid today"
                value={formatMoney(data.today?.paid ?? 0)}
                // The frames print this note against a hard-coded failure.
                // Here it only appears when a payment actually failed today,
                // and it names the provider that failed.
                note={
                  data.today && data.today.failedCount > 0
                    ? `${data.today.failedCount} order${
                        data.today.failedCount === 1 ? "" : "s"
                      } attempted for ${formatMoneyCompact(data.today.failedAmount)} — ${
                        data.today.failedProviders.join(", ") || "payment"
                      } failed`
                    : "Settled payments only"
                }
                noteTone={data.today && data.today.failedCount > 0 ? "danger" : "muted"}
              />
              <MoneyFigure
                label="Lifetime collected"
                value={formatMoneyCompact(data.finance.grossCollectedTotal)}
                note={`Across ${stats?.totalProducts ?? 0} products, ${
                  stats?.totalStores ?? 0
                } stores`}
              />
              <MoneyFigure
                label="Owed to vendors"
                value={formatMoney(data.finance.vendorLiabilityBalance)}
                note={
                  data.finance.pendingWithdrawalTotal > 0
                    ? `${formatMoney(data.finance.pendingWithdrawalTotal)} requested`
                    : "Available for withdrawal, no requests open"
                }
              />
              <MoneyFigure
                label="Held by ODOS"
                value={formatMoney(data.finance.currentBalance)}
                note="After fees, refunds and payouts"
              />
            </>
          ) : (
            <EmptyState
              title="Money isn't part of your access"
              description="Ask a super admin for the finance permission to see what the marketplace has collected."
            />
          )}
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,712fr)_minmax(0,420fr)]">
        <Panel
          title="Orders that need action"
          link={{ label: "All orders", to: "/orders" }}
        >
          {problems.length === 0 ? (
            <EmptyState
              title="No orders need chasing"
              description="Nothing recent has a failed payment or has been paid for without being shipped."
            />
          ) : (
            <>
              {problems.map(({ order, label, tone, action }) => (
                <div
                  key={order.id}
                  className="flex items-center gap-4 border-b border-lineSoft px-4 py-3 last:border-b-0"
                >
                  <Link
                    to={`/orders/${order.id}`}
                    className="w-28 shrink-0 font-mono text-body text-textStrong hover:underline"
                  >
                    {order.orderNumber}
                  </Link>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-textStrong">
                      {order.customerName}
                    </span>
                    <span className="block truncate text-label text-textMuted">
                      {order.storeName}
                    </span>
                  </span>
                  <span className="hidden w-44 shrink-0 items-center gap-2 text-body sm:flex">
                    <span
                      aria-hidden
                      className={`size-1.5 rounded-full ${
                        tone === "danger" ? "bg-danger" : "bg-warning"
                      }`}
                    />
                    <span className={tone === "danger" ? "text-danger-text" : "text-ink2"}>
                      {label}
                    </span>
                  </span>
                  <span className="w-24 shrink-0 text-right text-body tabular-nums text-textStrong">
                    {formatMoney(order.totalAmount)}
                  </span>
                  <Link
                    to={action.to}
                    className="hidden w-28 shrink-0 text-right text-label text-textMuted transition hover:text-textStrong lg:block"
                  >
                    {action.label} <span aria-hidden>→</span>
                  </Link>
                </div>
              ))}
              <p className="px-4 py-2.5 text-label text-textSubtle">
                {(data.overview?.recentOrders.length ?? 0) - problems.length} other recent order
                {(data.overview?.recentOrders.length ?? 0) - problems.length === 1
                  ? " is"
                  : "s are"}{" "}
                moving normally.
              </p>
            </>
          )}
        </Panel>

        <Panel
          title="Paid orders · last 30 days"
          link={canAccess("analytics") ? { label: "30d", to: "/analytics" } : undefined}
          bodyClassName="p-4"
        >
          {data.chart ? (
            <>
              <p className="flex items-baseline gap-3">
                <span className="text-kpi text-textStrong">
                  {data.chart.totalOrders} order{data.chart.totalOrders === 1 ? "" : "s"}
                </span>
                <span className="text-label text-textMuted">
                  {formatMoneyCompact(data.chart.totalRevenue)} paid
                </span>
              </p>
              <div className="mt-4">
                <Bars data={data.chart.data} days={data.chart.periodDays} />
              </div>
            </>
          ) : (
            <p className="text-body text-textMuted">No sales data for this period.</p>
          )}

          <div className="mt-5 border-t border-line pt-4">
            <p className="text-label text-textMuted">Top stores by paid orders</p>
            {data.topStores.length === 0 ? (
              <p className="mt-2 text-body text-textMuted">No store has a paid order yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {data.topStores.map((store) => (
                  <li key={store.storeId} className="flex items-baseline justify-between gap-3">
                    <Link
                      to={`/stores/${store.storeId}`}
                      className="min-w-0 truncate text-body text-ink2 transition hover:text-textStrong"
                    >
                      {store.storeName}
                    </Link>
                    <span className="shrink-0 text-body tabular-nums text-textStrong">
                      {store.orders}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>

      {canAccess("audit_log") ? (
        <Panel title="Recent activity" link={{ label: "Audit log", to: "/audit" }}>
          {data.activity.length === 0 ? (
            <EmptyState
              title="Nothing recorded yet"
              description="Admin actions and system events appear here as they happen."
            />
          ) : (
            data.activity.map((event) => (
              <div
                key={event.id}
                className="flex items-baseline gap-4 border-b border-lineSoft px-4 py-2.5 last:border-b-0"
              >
                <span className="w-24 shrink-0 text-label tabular-nums text-textMuted">
                  {formatShortDateTime(event.createdAt)}
                </span>
                <span className="w-40 shrink-0 truncate text-body text-textStrong">
                  {humanizeActorLabel(event.actorType)}
                </span>
                <span className="min-w-0 flex-1 truncate text-body text-ink2">
                  {humanizeAuditAction(event.action, event.eventType)}
                  {event.entityType ? ` · ${event.entityType}` : ""}
                </span>
              </div>
            ))
          )}
        </Panel>
      ) : null}
    </div>
  );
}

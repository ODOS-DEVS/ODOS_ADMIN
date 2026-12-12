import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChip, FilterRow } from "@/components/ui/FilterRow";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Table, TableFooter, type Column } from "@/components/ui/Table";
import { Views } from "@/components/ui/Views";
import { getOrders } from "@/api/ordersApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import type { Order } from "@/types";
import { exportCsv } from "@/utils/exportCsv";
import { formatMoney, formatShortDateTime } from "@/utils/format";

const PAGE_SIZE = 15;

/**
 * How long a paid order may sit unshipped before it counts as needing action.
 * Matches the dashboard's grace so the two pages cannot disagree about which
 * orders are late.
 */
const UNSHIPPED_GRACE_DAYS = 2;

function daysSince(value: string) {
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}

function needsAction(order: Order) {
  if (order.paymentStatus === "failed") return true;
  const unshipped = order.status === "pending" || order.status === "confirmed";
  return order.paymentStatus === "paid" && unshipped && daysSince(order.createdAt) >= UNSHIPPED_GRACE_DAYS;
}

const VIEWS = [
  { id: "all", label: "All", match: () => true },
  { id: "needs-action", label: "Needs action", match: needsAction },
  {
    id: "unpaid",
    label: "Unpaid",
    match: (order: Order) =>
      order.paymentStatus === "pending" || order.paymentStatus === "failed",
  },
  {
    id: "in-delivery",
    label: "In delivery",
    match: (order: Order) => order.status === "ready" || order.status === "out_for_delivery",
  },
  { id: "delivered", label: "Delivered", match: (order: Order) => order.status === "delivered" },
  { id: "cancelled", label: "Cancelled", match: (order: Order) => order.status === "cancelled" },
] as const;

const DATE_WINDOWS = [
  { value: "30", label: "last 30 days" },
  { value: "7", label: "last 7 days" },
  { value: "90", label: "last 90 days" },
  { value: "all", label: "all time" },
];

export function FullOrdersPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const view = searchParams.get("view") ?? "all";
  const query = searchParams.get("q") ?? "";
  const store = searchParams.get("store") ?? "all";
  const payment = searchParams.get("payment") ?? "all";
  const window = searchParams.get("window") ?? "30";
  const page = Number(searchParams.get("page") ?? "0");

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === "all") next.delete(key);
    else next.set(key, value);
    // Any change to what is being looked at returns to the first page;
    // staying on page 4 of a filter that now has two results is a dead end.
    if (key !== "page") next.delete("page");
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void (async () => {
      try {
        // Fetched whole so the view counts are real totals rather than counts
        // of the page in front of you. /admin/orders has no per-status count
        // endpoint, and a tab that says 2 while meaning "2 on this page" is
        // the kind of number this redesign is against. fetchAllAdminPages is
        // capped, so this cannot run away.
        const all = await getOrders(token);
        if (!cancelled) setOrders(all);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const stores = useMemo(
    () => [...new Set(orders.map((order) => order.storeName).filter(Boolean))].sort(),
    [orders],
  );

  const withinWindow = useMemo(() => {
    if (window === "all") return orders;
    const days = Number(window);
    return orders.filter((order) => daysSince(order.createdAt) <= days);
  }, [orders, window]);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        VIEWS.map((entry) => [entry.id, withinWindow.filter(entry.match).length]),
      ) as Record<string, number>,
    [withinWindow],
  );

  const rows = useMemo(() => {
    const matcher = VIEWS.find((entry) => entry.id === view) ?? VIEWS[0];
    const needle = query.trim().toLowerCase();
    return withinWindow
      .filter(matcher.match)
      .filter((order) => (store === "all" ? true : order.storeName === store))
      .filter((order) => (payment === "all" ? true : order.paymentStatus === payment))
      .filter(
        (order) =>
          !needle ||
          order.orderNumber.toLowerCase().includes(needle) ||
          order.customerName.toLowerCase().includes(needle),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [withinWindow, view, store, payment, query]);

  const pageRows = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const columns: Column<Order>[] = [
    {
      id: "order",
      header: "Order",
      width: 120,
      render: (order) => <span className="font-mono text-textStrong">{order.orderNumber}</span>,
    },
    {
      id: "placed",
      header: "Placed",
      width: 130,
      render: (order) => formatShortDateTime(order.createdAt),
    },
    {
      id: "customer",
      header: "Customer",
      render: (order) => <span className="text-textStrong">{order.customerName}</span>,
    },
    { id: "store", header: "Store", width: 160, render: (order) => order.storeName },
    {
      id: "total",
      header: "Total",
      width: 110,
      align: "right",
      render: (order) => (
        <span className="tabular-nums text-textStrong">{formatMoney(order.totalAmount)}</span>
      ),
    },
    {
      id: "payment",
      header: "Payment",
      width: 120,
      render: (order) => <StatusBadge status={order.paymentStatus} />,
    },
    {
      id: "fulfilment",
      header: "Fulfilment",
      width: 150,
      render: (order) => <StatusBadge status={order.status} />,
    },
  ];

  const monthOrders = orders.filter((order) => daysSince(order.createdAt) <= 30).length;
  const actionable = counts["needs-action"] ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Orders"
        description={
          isLoading
            ? "Loading…"
            : `${monthOrders} order${monthOrders === 1 ? "" : "s"} in the last 30 days${
                actionable > 0 ? ` · ${actionable} need action` : " · none need action"
              }`
        }
        actions={
          <Button
            onClick={() => {
              exportCsv(`orders-${new Date().toISOString().slice(0, 10)}.csv`, rows, [
                { header: "Order", value: (order) => order.orderNumber },
                { header: "Placed", value: (order) => order.createdAt },
                { header: "Customer", value: (order) => order.customerName },
                { header: "Store", value: (order) => order.storeName },
                { header: "Total", value: (order) => order.totalAmount },
                { header: "Payment", value: (order) => order.paymentStatus },
                { header: "Fulfilment", value: (order) => order.status },
              ]);
              showToast({
                title: "Export started",
                description: `${rows.length} order${rows.length === 1 ? "" : "s"} in this view.`,
                tone: "success",
              });
            }}
            disabled={rows.length === 0}
          >
            Export CSV
          </Button>
        }
      />

      <Views
        views={VIEWS.map((entry) => ({
          id: entry.id,
          label: entry.label,
          count: counts[entry.id] ?? 0,
        }))}
        activeId={view}
        onChange={(id) => setParam("view", id)}
      />

      <FilterRow
        search={{
          value: query,
          onChange: (value) => setParam("q", value),
          placeholder: "Order number or customer",
        }}
      >
        <FilterChip
          label="Store"
          selected={store}
          onChange={(value) => setParam("store", value)}
          options={[
            { value: "all", label: "All stores" },
            ...stores.map((name) => ({ value: name, label: name })),
          ]}
        />
        <FilterChip
          label="Payment"
          selected={payment}
          onChange={(value) => setParam("payment", value)}
          options={[
            { value: "all", label: "Any payment" },
            { value: "paid", label: "Paid" },
            { value: "pending", label: "Pending" },
            { value: "failed", label: "Failed" },
            { value: "refunded", label: "Refunded" },
          ]}
        />
        <FilterChip
          label="Date"
          selected={window === "30" ? "all" : window}
          onChange={(value) => setParam("window", value === "all" ? "30" : value)}
          options={DATE_WINDOWS.map((entry) => ({
            value: entry.value === "30" ? "all" : entry.value,
            label: entry.label,
          }))}
        />
      </FilterRow>

      <Table
        columns={columns}
        rows={pageRows}
        rowKey={(order) => order.id}
        rowHref={(order) => `/orders/${order.id}`}
        empty={
          failed ? (
            <EmptyState
              title="Orders didn’t load"
              description="The order service didn’t answer. Reload the page to try again."
            />
          ) : isLoading ? (
            <EmptyState title="Loading orders…" description="Fetching the order book." />
          ) : (
            <EmptyState
              title="No orders match this view"
              description={
                view === "all"
                  ? "Nothing has been ordered in this window yet."
                  : "Try a wider date range, or clear the filters above."
              }
            />
          )
        }
        footer={
          rows.length > 0 ? (
            <TableFooter
              page={page}
              pageSize={PAGE_SIZE}
              total={rows.length}
              onPrevious={() => setParam("page", String(Math.max(0, page - 1)))}
              onNext={() => setParam("page", String(page + 1))}
            />
          ) : undefined
        }
      />
    </div>
  );
}

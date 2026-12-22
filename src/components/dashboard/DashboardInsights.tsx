import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { HealthGrid, type HealthItem } from "@/components/analytics/InsightKit";
import type { InsightData } from "@/components/dashboard/useInsightData";
import type { AdminVendorWithdrawalRequest } from "@/types";
import {
  compareSameTime,
  formatAge,
  formatPercent,
  levelFor,
  paymentOutcomes,
  payoutBacklog,
  periodPair,
  totalsFor,
  unpaidCheckouts,
} from "@/utils/analyticsInsights";
import { formatCurrency } from "@/utils/format";
import { formatMoney } from "@/utils/money";

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function clock(date: Date) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(date);
}

function difference(now: number, then: number, noun: string) {
  const delta = now - then;
  if (delta === 0) return `the same as by this time yesterday`;
  return `${Math.abs(delta)} ${delta > 0 ? "more" : "fewer"} ${noun} than by this time yesterday`;
}

/**
 * "Today at a glance": what has happened so far today, in sentences, with the
 * comparison an operator would otherwise work out in their head. Every
 * number is counted from the order, payout and delivery lists.
 */
export function TodayAtAGlance({
  insight,
  payoutRequests,
  showMoney,
  showPayouts,
}: {
  insight: InsightData | null;
  payoutRequests: AdminVendorWithdrawalRequest[];
  showMoney: boolean;
  showPayouts: boolean;
}) {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const orders = insight?.orders?.rows;
  const now = insight?.loadedAt ?? new Date();
  const sentences: Array<{ key: string; node: React.ReactNode }> = [];

  if (orders) {
    const { today, yesterday, lastWeek } = compareSameTime(orders, now);
    if (today.placed === 0) {
      sentences.push({
        key: "orders",
        node: (
          <>
            No orders yet today (it's {clock(now)}).{" "}
            {yesterday.placed > 0
              ? `By this time yesterday there were ${yesterday.placed}.`
              : "Yesterday was quiet by this time too."}
          </>
        ),
      });
    } else {
      sentences.push({
        key: "orders",
        node: (
          <>
            <strong className="font-semibold text-ink">{plural(today.placed, "order")}</strong> placed so far
            today{showMoney ? (
              <>
                {" "}for <strong className="font-semibold text-ink">{formatCurrency(today.placedValue)}</strong>
              </>
            ) : null}
            , {difference(today.placed, yesterday.placed, today.placed - yesterday.placed === 1 || today.placed - yesterday.placed === -1 ? "order" : "orders")}.
            {" "}
            {today.paid === today.placed
              ? "All of them are paid."
              : today.paid === 0
                ? "None of them is paid yet."
                : `${today.paid} of them ${today.paid === 1 ? "is" : "are"} paid${showMoney ? ` (${formatCurrency(today.paidValue)})` : ""}.`}
            {" "}
            <span className="text-textMuted">
              Same day last week: {plural(lastWeek.placed, "order")} by {clock(now)}.
            </span>
          </>
        ),
      });
    }
  }

  if (showPayouts) {
    const backlog = payoutBacklog(payoutRequests, now);
    if (backlog.count > 0) {
      sentences.push({
        key: "payouts",
        node: (
          <>
            {backlog.count === 1 ? "One payout" : `${backlog.count} payouts`} of{" "}
            <strong className="font-semibold text-ink">{formatMoney(backlog.amount)}</strong>{" "}
            {backlog.count === 1 ? "is" : "are"} waiting
            {backlog.oldestHours !== null
              ? `${backlog.count === 1 ? ", for" : ", the oldest for"} ${formatAge(backlog.oldestHours)}`
              : ""}
            .{" "}
            <button
              type="button"
              onClick={() => navigate("/payouts?status=pending")}
              className="text-ink2 underline decoration-lineStrong underline-offset-4 hover:text-ink hover:decoration-ink"
            >
              Review payouts
            </button>
          </>
        ),
      });
    }
  }

  const delivery = insight?.delivery;
  // Say where the orders actually are, from their stage counts, rather than
  // calling every paid order "on the way".
  const stage = (key: string) => delivery?.stageCounts?.[key] ?? 0;
  const fulfilmentParts = [
    stage("pending") > 0 ? `${stage("pending")} waiting for the store to confirm` : null,
    stage("confirmed") + stage("processing") + stage("ready") > 0
      ? `${stage("confirmed") + stage("processing") + stage("ready")} being prepared`
      : null,
    stage("out_for_delivery") > 0 ? `${stage("out_for_delivery")} on the way to customers` : null,
  ].filter(Boolean) as string[];
  if (delivery && delivery.totalActive > 0) {
    sentences.push({
      key: "delivery",
      node: (
        <>
          {plural(delivery.totalActive, "paid order")} in fulfilment
          {fulfilmentParts.length > 0 ? `: ${fulfilmentParts.join(", ")}` : ""}
          {delivery.delayedCount > 0 ? (
            <>
              ;{" "}
              <strong className="font-semibold text-ink">
                {delivery.delayedCount} {delivery.delayedCount === 1 ? "has" : "have"} sat in one stage too long
              </strong>
            </>
          ) : ", none of them late"}
          {delivery.exceptionsCount > 0 ? `, and ${plural(delivery.exceptionsCount, "customer")} reported a problem` : ""}.{" "}
          <button
            type="button"
            onClick={() => navigate("/orders/delivery-ops")}
            className="text-ink2 underline decoration-lineStrong underline-offset-4 hover:text-ink hover:decoration-ink"
          >
            Open delivery board
          </button>
        </>
      ),
    });
  }

  if (sentences.length === 0) return null;

  return (
    <section aria-labelledby="glance-title" className="rounded-card border border-line bg-surface px-4 py-3.5 sm:px-5">
      <h2 id="glance-title" className="sr-only">
        Today at a glance
      </h2>
      <ul className="space-y-1.5">
        {sentences.map((sentence, index) => (
          <li
            key={sentence.key}
            // Phones show the first sentence until "Show more"; desktop shows all.
            className={`font-display text-[16px] leading-[26px] text-ink2 ${index > 0 && !expanded ? "max-sm:hidden" : ""}`}
          >
            {sentence.node}
          </li>
        ))}
      </ul>
      {sentences.length > 1 ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="mt-1.5 min-h-10 text-[13.5px] font-medium text-ink2 underline decoration-lineStrong underline-offset-4 hover:text-ink sm:hidden"
        >
          {expanded ? "Show less" : `Show ${sentences.length - 1} more`}
        </button>
      ) : null}
    </section>
  );
}

/**
 * Six vital signs for the last 7 days, each with a plain verdict. Thresholds
 * are deliberately simple and written into the (i) text so nobody has to
 * guess why a dot is amber.
 */
export function MarketplaceHealth({
  insight,
  payoutRequests,
  showPayouts,
}: {
  insight: InsightData | null;
  payoutRequests: AdminVendorWithdrawalRequest[];
  showPayouts: boolean;
}) {
  const navigate = useNavigate();
  if (!insight) return null;
  const now = insight.loadedAt;
  const { current } = periodPair(7, now);
  const items: HealthItem[] = [];

  if (insight.payments) {
    const outcome = paymentOutcomes(insight.payments.rows, current.from, current.to);
    const rate = outcome.failureRate;
    items.push({
      key: "payments",
      label: "Failed payments",
      value: formatPercent(rate),
      level: levelFor(rate, 0.1, 0.2),
      meaning:
        rate === null
          ? "No payment has finished in the last 7 days."
          : `${outcome.failed} of ${outcome.succeeded + outcome.failed} finished payments failed in 7 days.`,
      info: "Failed payments divided by payments that finished (paid or failed) in the last 7 days. Payments still waiting are left out. Healthy below 10%, worth a look from 20%.",
      onOpen: () => navigate("/finance/full"),
      openLabel: "See payments",
    });
  }

  const orders = insight.orders?.rows;
  if (orders) {
    const unpaid = unpaidCheckouts(orders, current.from, current.to, now);
    items.push({
      key: "unpaid",
      label: "Checkouts never paid",
      value: formatPercent(unpaid.rate),
      level: levelFor(unpaid.rate, 0.25, 0.5),
      meaning:
        unpaid.placed === 0
          ? "No orders placed in the last 7 days."
          : `${unpaid.stale} of ${unpaid.placed} orders in 7 days were left unpaid.`,
      info: "Orders whose payment failed, expired or has been pending for more than 2 hours, divided by all orders placed in the last 7 days. High numbers usually mean a payment method is failing or customers are dropping off at checkout. Healthy below 25%, worth a look from 50%.",
      onOpen: () => navigate("/orders/full"),
      openLabel: "See orders",
    });

    const totals = totalsFor(orders, current.from, current.to);
    const cancelRate = totals.placed > 0 ? totals.cancelled / totals.placed : null;
    items.push({
      key: "cancelled",
      label: "Cancellations",
      value: formatPercent(cancelRate),
      level: levelFor(cancelRate, 0.05, 0.1),
      meaning:
        totals.placed === 0
          ? "No orders placed in the last 7 days."
          : totals.cancelled === 0
            ? "No order placed in the last 7 days was cancelled."
            : `${totals.cancelled} of ${totals.placed} orders in 7 days were cancelled.`,
      info: "Orders now marked cancelled, divided by all orders placed in the last 7 days. Healthy below 5%, worth a look from 10%.",
      onOpen: () => navigate("/orders/full?status=cancelled"),
      openLabel: "See cancelled orders",
    });

    const refundRate = totals.paid > 0 ? totals.refunded / totals.paid : null;
    items.push({
      key: "refunds",
      label: "Refunded orders",
      value: formatPercent(refundRate),
      level: levelFor(refundRate, 0.05, 0.1),
      meaning:
        totals.paid === 0
          ? "No paid orders in the last 7 days."
          : `${totals.refunded} of ${totals.paid} paid orders in 7 days had money sent back.`,
      info: "Paid orders from the last 7 days that were fully or partly refunded, divided by paid orders in the same days. Healthy below 5%, worth a look from 10%.",
      onOpen: () => navigate("/refunds/full"),
      openLabel: "See refunds",
    });
  }

  const delivery = insight.delivery;
  if (delivery) {
    const lateRate = delivery.totalActive > 0 ? delivery.delayedCount / delivery.totalActive : null;
    items.push({
      key: "delivery",
      label: "Late in fulfilment",
      value: delivery.totalActive > 0 ? `${delivery.delayedCount} of ${delivery.totalActive}` : "0",
      level: delivery.totalActive === 0 ? "good" : levelFor(lateRate, 0.0001, 0.25),
      meaning:
        delivery.totalActive === 0
          ? "No paid order is waiting to be fulfilled."
          : delivery.delayedCount === 0
            ? "Every paid order in progress is within its expected time."
            : `${plural(delivery.delayedCount, "paid order")} stayed in one stage longer than expected.`,
      info: "Live: paid orders not yet delivered that have stayed in their current stage (waiting for the store, packing, out for delivery) longer than that stage should take. Any late order is worth watching; a quarter or more needs a look.",
      onOpen: () => navigate("/orders/delivery-ops"),
      openLabel: "Open delivery board",
    });
  }

  if (showPayouts) {
    const backlog = payoutBacklog(payoutRequests, now);
    items.push({
      key: "payouts",
      label: "Oldest payout waiting",
      value: backlog.oldestHours === null ? "None" : formatAge(backlog.oldestHours),
      level: backlog.oldestHours === null ? "good" : levelFor(backlog.oldestHours, 24, 72),
      meaning:
        backlog.count === 0
          ? "No vendor is waiting on a payout."
          : `${plural(backlog.count, "request")}, ${formatMoney(backlog.amount)} in total.`,
      info: "How long the oldest vendor withdrawal request has been waiting for approval or transfer. Vendors notice after a day; healthy under 24 hours, worth a look after 3 days.",
      onOpen: () => navigate("/payouts?status=pending"),
      openLabel: "Open payouts",
    });
  }

  if (items.length === 0) return null;

  const needsLook = items.filter((item) => item.level === "act").length;
  const watching = items.filter((item) => item.level === "watch").length;

  return (
    <section aria-labelledby="health-title">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="health-title" className="font-display text-base font-semibold text-ink">
          Marketplace health
        </h2>
        <span className="text-[13px] text-textMuted">
          {needsLook > 0
            ? `${plural(needsLook, "sign")} to look at, last 7 days`
            : watching > 0
              ? `${plural(watching, "sign")} to watch, last 7 days`
              : "All healthy, last 7 days"}
        </span>
      </div>
      <HealthGrid items={items} />
    </section>
  );
}

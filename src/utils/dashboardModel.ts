import type { AdminPaymentTransaction } from "@/types";
import type { Order } from "@/types";

/**
 * Payment states that mean money actually arrived.
 *
 * The admin dashboard's own `revenue_today` and `total_revenue` sum
 * `Order.total_amount` across every order with no payment filter at all
 * (admin_controller.get_admin_dashboard), which is why the designers found
 * "Revenue today: GH₵210" counting a payment that had failed. Those two
 * figures are therefore never shown as money on this page; the settlement
 * ledger at /admin/finance/overview and the payment transactions below are,
 * because both only move when a payment succeeds.
 */
const SETTLED = new Set(["success", "successful", "paid", "completed"]);
const FAILED = new Set(["failed", "abandoned", "cancelled", "reversed"]);

export function isSettled(transaction: AdminPaymentTransaction) {
  return SETTLED.has(transaction.status.toLowerCase());
}

export function isFailed(transaction: AdminPaymentTransaction) {
  return FAILED.has(transaction.status.toLowerCase());
}

function isToday(value: string | null | undefined) {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export type TodaysMoney = {
  /** Sum of payments that actually settled today. */
  paid: number;
  /** Attempts that failed today, with what they were worth. */
  failedCount: number;
  failedAmount: number;
  /** The providers that failed, so the note can name them. */
  failedProviders: string[];
};

/**
 * What came in today, and what tried to and didn't.
 *
 * The second half is the point: a day with GH₵0.00 paid and one failed
 * GH₵210 attempt is a different day from one with no attempts at all, and
 * the console used to show both as nothing. Naming the provider turns it
 * into something actionable — the designers' first live-data finding is that
 * 4 of 5 Telecel Cash attempts failed in a month.
 */
export function summariseTodaysMoney(
  transactions: AdminPaymentTransaction[],
): TodaysMoney {
  const settledToday = transactions.filter(
    (transaction) => isSettled(transaction) && isToday(transaction.paidAt ?? transaction.createdAt),
  );
  const failedToday = transactions.filter(
    (transaction) => isFailed(transaction) && isToday(transaction.createdAt),
  );

  return {
    paid: settledToday.reduce((sum, transaction) => sum + transaction.amount, 0),
    failedCount: failedToday.length,
    failedAmount: failedToday.reduce((sum, transaction) => sum + transaction.amount, 0),
    failedProviders: [...new Set(failedToday.map((transaction) => transaction.provider))],
  };
}

export type OrderProblem = {
  order: Order;
  /** "Payment failed", "Paid, not shipped · 6 days". */
  label: string;
  tone: "danger" | "warning";
  action: { label: string; to: string };
};

/** How long a paid order may sit unshipped before it is a problem. */
const UNSHIPPED_GRACE_DAYS = 2;

function daysSince(value: string) {
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}

/**
 * The orders on this page are the ones something is wrong with.
 *
 * A dashboard that lists the five most recent orders is listing four that
 * are fine. These are picked by what has gone wrong rather than by when they
 * were placed, which is what makes the panel worth a second of attention.
 */
export function findOrderProblems(orders: Order[]): OrderProblem[] {
  const problems: OrderProblem[] = [];

  for (const order of orders) {
    if (order.paymentStatus === "failed") {
      problems.push({
        order,
        label: "Payment failed",
        tone: "danger",
        action: { label: "Contact buyer", to: `/orders/${order.id}` },
      });
      continue;
    }

    const unshipped = order.status === "pending" || order.status === "confirmed";
    if (order.paymentStatus === "paid" && unshipped) {
      const age = daysSince(order.createdAt);
      if (age >= UNSHIPPED_GRACE_DAYS) {
        problems.push({
          order,
          label: `Paid, not shipped · ${age} day${age === 1 ? "" : "s"}`,
          tone: "warning",
          action: { label: "Chase vendor", to: `/orders/${order.id}` },
        });
      }
    }
  }

  // Worst first: a failed payment outranks a late dispatch, and within a
  // tone the older one is the more urgent.
  return problems.sort((a, b) => {
    if (a.tone !== b.tone) return a.tone === "danger" ? -1 : 1;
    return new Date(a.order.createdAt).getTime() - new Date(b.order.createdAt).getTime();
  });
}

/** "King of Antique Furniture and 3 other stores" */
export function describeStores(storeNames: Array<string | null | undefined>): string {
  const names = [...new Set(storeNames.filter((name): name is string => Boolean(name)))];
  if (names.length === 0) return "No store named";
  if (names.length === 1) return `All from ${names[0]}`;
  return `All from ${names[0]} and ${names.length - 1} other store${
    names.length - 1 === 1 ? "" : "s"
  }`;
}

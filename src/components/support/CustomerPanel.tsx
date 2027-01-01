import { Link } from "react-router-dom";

import type { SupportEmailDetail } from "@/api/supportEmailApi";
import { formatListTime, STATUS_LABEL } from "@/components/support/inbox";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatCurrencyExact, formatDate, formatDateTime } from "@/utils/format";

const linkClass =
  "rounded-chip font-medium text-ink underline-offset-4 hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20";

const HISTORY: Record<string, string> = {
  resolve: "marked it resolved",
  reopen: "reopened it",
  spam: "marked it as spam",
  not_spam: "moved it out of spam",
};

/** One line for when the panel is folded away. */
export function customerSummary({ customer }: SupportEmailDetail) {
  if (!customer) return "No ODOS account uses this email address";
  if (customer.orderCount === null) return `${customer.name} has an ODOS account`;
  const orders = customer.orderCount === 1 ? "1 order" : `${customer.orderCount} orders`;
  return `${customer.name} has an ODOS account, ${orders}`;
}

/** Who is writing: their account, their orders and what they wrote about before. */
export function CustomerPanel({
  detail,
  canViewAccount,
  onOpenEmail,
}: {
  detail: SupportEmailDetail;
  canViewAccount: boolean;
  onOpenEmail: (threadId: string) => void;
}) {
  const { customer, earlier, history } = detail;
  return (
    <div className="space-y-5 text-[13px] leading-5">
      <section>
        <h3 className="font-semibold text-ink">Customer</h3>
        {customer ? (
          <>
            <p className="mt-1.5">
              {canViewAccount ? (
                <Link to={`/users/full/${customer.userId}`} className={linkClass}>
                  {customer.name}
                </Link>
              ) : (
                <span className="text-ink">{customer.name}</span>
              )}
            </p>
            <p className="text-textMuted">On ODOS since {formatDate(customer.joinedAt)}</p>
          </>
        ) : (
          <p className="mt-1.5 text-textMuted">
            No ODOS account uses this email address. Ask for the phone number or order number they used.
          </p>
        )}
      </section>

      {customer?.orders ? (
        <section>
          <h3 className="font-semibold text-ink">
            Orders <span className="font-normal tabular-nums text-textMuted">{customer.orderCount}</span>
          </h3>
          {customer.orders.length === 0 ? (
            <p className="mt-1.5 text-textMuted">No orders yet.</p>
          ) : (
            <ul className="mt-1 divide-y divide-lineSoft">
              {customer.orders.map((order) => (
                <li key={order.id} className="py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link to={`/orders/full/${order.id}`} className={`${linkClass} truncate`}>
                      {order.orderNumber}
                    </Link>
                    <span className="shrink-0 tabular-nums text-ink">{formatCurrencyExact(order.total)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <StatusBadge status={order.status} />
                    <span className="shrink-0 text-xs text-textMuted">{formatDate(order.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {(customer.orderCount ?? 0) > customer.orders.length ? (
            <p className="text-xs text-textMuted">The {customer.orders.length} newest are shown.</p>
          ) : null}
        </section>
      ) : null}

      {earlier.length ? (
        <section>
          <h3 className="font-semibold text-ink">Other emails from them</h3>
          <ul className="mt-1 divide-y divide-lineSoft">
            {earlier.map((thread) => (
              <li key={thread.id} className="py-2">
                <button type="button" onClick={() => onOpenEmail(thread.id)} className={`${linkClass} block max-w-full truncate text-left`}>
                  {thread.subject}
                </button>
                <p className="text-xs text-textMuted">
                  {STATUS_LABEL[thread.status]}, {formatListTime(thread.lastMessageAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {history.length ? (
        <section>
          <h3 className="font-semibold text-ink">What was done</h3>
          <ul className="mt-1.5 space-y-2">
            {history.map((event) => (
              <li key={`${event.action}-${event.at}`}>
                <p className="text-ink2">
                  {event.by}{" "}
                  {event.action === "assign" ? `gave it to ${event.to ?? "a colleague"}` : (HISTORY[event.action] ?? "changed it")}
                </p>
                <p className="text-xs text-textMuted">{formatDateTime(event.at)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

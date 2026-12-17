import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { useRecordCrumb } from "@/components/layout/RecordCrumb";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getOrder } from "@/api/ordersApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { AdminOrderDetail } from "@/types";
import { formatMoney } from "@/utils/format";
import { describeOrder, describePayoutEffect, findStatusMismatch } from "@/utils/orderStatus";

/** A label/value row, as every panel on the right of this screen is built from. */
function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-lineSoft px-4 py-2 last:border-b-0">
      <dt className="w-[110px] shrink-0 text-body text-textMuted">{term}</dt>
      <dd className="min-w-0 flex-1 text-body text-textStrong">{children}</dd>
    </div>
  );
}

function MoneyRow({
  term,
  value,
  strong,
}: {
  term: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-lineSoft px-4 py-1.5 last:border-b-0">
      <span className={`text-body ${strong ? "text-textStrong" : "text-textMuted"}`}>{term}</span>
      <span
        className={`text-body tabular-nums ${strong ? "font-medium text-textStrong" : "text-ink2"}`}
      >
        {formatMoney(value)}
      </span>
    </div>
  );
}

const TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { token } = useAdminAuth();
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useRecordCrumb(order?.orderNumber);

  useEffect(() => {
    if (!token || !orderId) return;
    let cancelled = false;
    void (async () => {
      try {
        const detail = await getOrder(token, orderId);
        if (!cancelled) setOrder(detail);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, orderId]);

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span
          className="size-6 animate-spin rounded-full border-2 border-accent border-t-transparent"
          role="status"
          aria-label="Loading the order"
        />
      </div>
    );
  }

  if (failed || !order) {
    return (
      <Panel>
        <EmptyState
          title="That order didn’t load"
          description="It may have been removed, or the order service didn’t answer."
          action={<Link to="/orders"><Button>Back to orders</Button></Link>}
        />
      </Panel>
    );
  }

  const mismatch = findStatusMismatch(order);
  const paid = order.paymentStatus === "paid" ? order.totalAmount : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-h1 font-semibold text-textStrong">
              {order.orderNumber}
            </h1>
            {/* One status, and it is the one the customer sees. */}
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-body text-textMuted">
            {describeOrder(order, formatMoney)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {order.customerEmail ? (
            <a href={`mailto:${order.customerEmail}`}>
              <Button>Contact buyer</Button>
            </a>
          ) : null}
        </div>
      </div>

      {/* The designers' finding #2: an order cancelled for everyone except the
          seller, whose app still invites them to pack it. Shown as a problem
          with a consequence, not as a third status in a tab. */}
      {mismatch ? (
        <div className="flex flex-wrap items-center gap-3 rounded-card border border-warning/30 bg-warning-soft px-4 py-2.5">
          <p className="min-w-0 flex-1 text-body text-warning-text">{mismatch.message}</p>
          <Link
            to={`/vendors?q=${encodeURIComponent(order.storeName)}`}
            className="shrink-0 text-body font-medium text-warning-text underline-offset-2 hover:underline"
          >
            Open the vendor <span aria-hidden>→</span>
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,772fr)_minmax(0,360fr)]">
        <div className="space-y-4">
          <Panel
            title="Items"
            meta={`${order.items.length} item${order.items.length === 1 ? "" : "s"}`}
          >
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-4 border-b border-lineSoft px-4 py-3"
              >
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="size-11 shrink-0 rounded-control border border-line object-cover"
                  />
                ) : (
                  <span className="size-11 shrink-0 rounded-control border border-line bg-canvas" />
                )}
                <span className="min-w-0 flex-1">
                  <Link
                    to={`/products/${item.productId}`}
                    className="block truncate text-body text-textStrong hover:underline"
                  >
                    {item.title}
                  </Link>
                  <span className="block truncate text-label text-textSubtle">
                    {[item.selectedColor, item.selectedSize].filter(Boolean).join(" · ") ||
                      "No variant"}
                  </span>
                </span>
                <span className="shrink-0 text-body tabular-nums text-ink2">
                  {item.quantity} × {formatMoney(item.unitPrice)}
                </span>
              </div>
            ))}
            <MoneyRow term="Subtotal" value={order.subtotalAmount} />
            <MoneyRow term="Shipping" value={order.shippingAmount} />
            {order.discountAmount > 0 ? (
              <MoneyRow
                term={order.voucherCode ? `Voucher ${order.voucherCode}` : "Discount"}
                value={-order.discountAmount}
              />
            ) : null}
            <MoneyRow term="Total" value={order.totalAmount} strong />
            <MoneyRow term="Paid" value={paid} />
          </Panel>

          <Panel title="Timeline">
            {order.timeline.length === 0 ? (
              <EmptyState
                title="No events recorded"
                description="Nothing has happened to this order since it was placed."
              />
            ) : (
              order.timeline.map((event) => (
                <div
                  key={event.id}
                  className="flex items-start gap-4 border-b border-lineSoft px-4 py-3 last:border-b-0"
                >
                  <span className="w-16 shrink-0 text-label tabular-nums text-textMuted">
                    {TIME.format(new Date(event.occurredAt))}
                  </span>
                  <span
                    aria-hidden
                    className="mt-1.5 size-[7px] shrink-0 rounded-full bg-textSubtle"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body text-textStrong">
                      {event.status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}
                    </span>
                    {event.note ? (
                      <span className="block text-label text-textMuted">{event.note}</span>
                    ) : null}
                  </span>
                </div>
              ))
            )}
          </Panel>

          <Panel title="Payment">
            <dl>
              <Row term="Status">
                <StatusBadge status={order.paymentStatus} />
                {order.paymentStatus === "failed" ? (
                  <span className="ml-2 text-textMuted">nothing was charged</span>
                ) : null}
              </Row>
              <Row term="Method">{order.paymentLabel || order.paymentType || "—"}</Row>
              <Row term="Provider">{order.paymentProvider || "—"}</Row>
              <Row term="Reference">
                <span className="break-all font-mono text-label">
                  {order.paymentReference || "—"}
                </span>
              </Row>
              <Row term="Payer phone">
                {order.paymentPhone || (
                  <span className="text-textMuted">Not returned by provider</span>
                )}
              </Row>
            </dl>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel
            title="Customer"
            link={{ label: "Profile", to: `/customers/${order.customerId}` }}
          >
            <dl>
              <Row term="Name">{order.customerName}</Row>
              <Row term="Email">
                <span className="break-all">{order.customerEmail || "—"}</span>
              </Row>
              <Row term="Phone">{order.customerPhoneNumber || "—"}</Row>
            </dl>
          </Panel>

          <Panel title="Delivery">
            <dl>
              <Row term="Recipient">
                {order.addressFullName}
                {order.addressPhone ? ` · ${order.addressPhone}` : ""}
              </Row>
              <Row term="Address">
                {[order.addressStreet, order.addressCity, order.addressRegion]
                  .filter(Boolean)
                  .join(", ") || "—"}
              </Row>
              <Row term="Method">{order.deliveryMethodLabel || order.deliveryMethod || "—"}</Row>
              <Row term="Dispatched">
                {order.dispatchedAt ? (
                  new Date(order.dispatchedAt).toLocaleString("en-GB")
                ) : (
                  <span className="text-textMuted">Not dispatched</span>
                )}
              </Row>
            </dl>
          </Panel>

          <Panel title="Store">
            <dl>
              <Row term="Store">{order.storeName}</Row>
              <Row term="Vendor status">
                {mismatch ? (
                  <span className="text-warning-text">{mismatch.vendorLabel}</span>
                ) : (
                  <StatusBadge status={String(order.vendorStatus)} />
                )}
              </Row>
              <Row term="Payout effect">
                <span className="text-textMuted">{describePayoutEffect(order)}</span>
              </Row>
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}

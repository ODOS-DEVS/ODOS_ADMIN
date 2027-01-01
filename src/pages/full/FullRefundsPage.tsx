import { BanknoteArrowDown, CircleAlert, Clock, HandCoins } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import {
  decideCancellation,
  getCancellationRequestsPage,
  getRefundsPage,
  markRefundFailed,
  markRefundPaid,
  payRefundToWallet,
  type AdminCancellationRequest,
  type AdminRefund,
} from "@/api/refundsApi";
import { AdminFullHeader } from "@/components/admin/AdminShell";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { MetricStat } from "@/components/directory/MetricStat";
import { StatePill } from "@/components/directory/StatePill";
import { toneForStatus } from "@/components/directory/statusTone";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { FormField } from "@/components/ui/FormField";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useInfiniteAdminList } from "@/hooks/useInfiniteAdminList";
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";
import { loadedCaption } from "@/utils/paginationUi";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Waiting to be paid" },
  { value: "approved", label: "Approved" },
  { value: "processing", label: "Being sent" },
  { value: "successful", label: "Paid out" },
  { value: "failed", label: "Failed" },
];

const REASON_LABELS: Record<string, string> = {
  ordered_by_mistake: "Ordered by mistake",
  found_better_price: "Found a better price",
  changed_my_mind: "Changed their mind",
  wrong_product: "Wrong product",
  wrong_delivery_details: "Wrong delivery details",
  taking_too_long: "Taking too long",
  duplicate_order: "Duplicate order",
  out_of_stock: "Out of stock",
  product_unavailable: "Product unavailable",
  listing_error: "Listing was wrong",
  cannot_fulfil: "Vendor couldn't fulfil it",
  payment_concern: "Payment concern",
  policy_violation: "Policy violation",
  vendor_issue: "Vendor issue",
  customer_request: "Customer request",
  system_error: "System error",
  other: "Other",
};

const reasonLabel = (code?: string | null) =>
  code ? (REASON_LABELS[code] ?? code.replace(/_/g, " ")) : "—";

const money = (value?: number | null) => (value == null ? "—" : `GHS ${value.toLocaleString()}`);

const inputClass =
  "w-full rounded-card border border-line bg-surface px-3 py-2 text-sm text-textStrong outline-none focus:border-accent";

/**
 * The refund and cancellation desk.
 *
 * ODOS collects through KutanaPay, which exposes no refund endpoint — so money
 * going back to a shopper is a staff member making a transfer by hand and then
 * recording it here. Everything on this page follows from that: a refund is a
 * to-do item with a payee and an amount, "Paid out" demands the transfer
 * reference as evidence, and the already-refunded total sits next to the
 * order total so nobody pays out more than was collected.
 *
 * The cancellation queue underneath is the escalation path. A request is only
 * held when the vendor had already accepted the order; an admin resolving one
 * is what stops a vendor ignoring a valid cancellation indefinitely.
 */
export function FullRefundsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState("pending");
  const [paying, setPaying] = useState<AdminRefund | null>(null);
  const [failing, setFailing] = useState<AdminRefund | null>(null);
  const [walleting, setWalleting] = useState<AdminRefund | null>(null);
  const [deciding, setDeciding] = useState<AdminCancellationRequest | null>(null);
  const [providerReference, setProviderReference] = useState("");
  const [note, setNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const loadRefunds = useCallback(
    (tokenValue: string, params: Parameters<typeof getRefundsPage>[1] = {}) =>
      getRefundsPage(tokenValue, {
        ...params,
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      }),
    [statusFilter],
  );

  const refunds = useInfiniteAdminList({
    loadPage: loadRefunds,
    getId: (row: AdminRefund) => row.id,
    // Ask the server again when the filter changes; without this the old rows stayed.
    resetKey: statusFilter,
  });

  const cancellations = useInfiniteAdminList({
    loadPage: getCancellationRequestsPage,
    getId: (row: AdminCancellationRequest) => row.id,
  });

  const totals = useMemo(() => {
    const rows = refunds.items;
    const owed = rows.filter((r) => !["successful", "failed"].includes(r.status));
    return {
      open: owed.length,
      openValue: owed.reduce((sum, r) => sum + r.amount, 0),
      failed: rows.filter((r) => r.status === "failed").length,
      paid: rows.filter((r) => r.status === "successful").length,
    };
  }, [refunds.items]);

  // The server gives no totals, so the tiles count the rows shown and say so.
  const isWholeList = statusFilter === "all" && !refunds.hasMore;
  const shownCaption = (whenComplete: string) => (isWholeList ? whenComplete : "In the refunds shown below");

  const closeDialogs = () => {
    setPaying(null);
    setFailing(null);
    setWalleting(null);
    setDeciding(null);
    setProviderReference("");
    setNote("");
  };

  const run = async (action: () => Promise<unknown>, success: string, refreshCancellations = false) => {
    if (!token) return;
    setActionLoading(true);
    try {
      await action();
      showToast({ title: success, tone: "success" });
      refunds.refresh();
      if (refreshCancellations) cancellations.refresh();
      closeDialogs();
    } catch (err) {
      showToast({
        title: "That didn't work",
        description: err instanceof Error ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminFullHeader
        eyebrow="Finance"
        title="Refunds & cancellations"
        description="Money owed back to shoppers, and cancellation requests a vendor has left unanswered."
        backRoute="/finance/full"
        backLabel="Finance"
        onRefresh={() => {
          refunds.refresh();
          cancellations.refresh();
        }}
        refreshing={refunds.isLoading}
      />

      <div className="kpi-strip">
        <MetricStat
          label="Waiting to be paid"
          value={totals.open.toLocaleString()}
          icon={HandCoins}
          tone={totals.open > 0 ? "warning" : "default"}
          caption={`${money(totals.openValue)} owed${isWholeList ? "" : ", in the refunds shown below"}`}
          animationDelay={40}
        />
        <MetricStat
          label="Paid out"
          value={totals.paid.toLocaleString()}
          icon={BanknoteArrowDown}
          tone="success"
          caption={shownCaption("Money sent back")}
          animationDelay={80}
        />
        <MetricStat
          label="Failed transfers"
          value={totals.failed.toLocaleString()}
          icon={CircleAlert}
          tone={totals.failed > 0 ? "danger" : "default"}
          caption={shownCaption(totals.failed > 0 ? "Need another attempt" : "None")}
          animationDelay={120}
        />
        <MetricStat
          label="Held cancellations"
          value={cancellations.items.length.toLocaleString()}
          icon={Clock}
          tone={cancellations.items.length > 0 ? "warning" : "default"}
          caption={loadedCaption(cancellations.hasMore, "Waiting for a decision")}
          animationDelay={160}
        />
      </div>

      <FilterSelect
        value={statusFilter}
        onChange={(event) => setStatusFilter(event.target.value)}
        options={STATUS_OPTIONS}
      />

      <DirectorySection
        cardTitle="Refunds"
        count={refunds.items.length}
        data={refunds.items}
        keyExtractor={(row) => row.id}
        isLoading={refunds.isLoading}
        error={refunds.error}
        onRetry={refunds.refresh}
        emptyTitle="Nothing to refund"
        emptyDescription="No refunds match this filter."
        columns={[
          {
            key: "refund",
            header: "Refund",
            render: (row) => (
              <div>
                <p className="font-medium">{row.reference}</p>
                <p className="mt-1 text-xs text-textMuted">
                  {row.orderNumber}, raised {formatDate(row.createdAt)}
                </p>
              </div>
            ),
          },
          {
            key: "payee",
            header: "Pay back to",
            render: (row) => (
              <div className="text-xs">
                <p className="font-medium">{row.customerName ?? "—"}</p>
                <p className="mt-1 text-textMuted">{row.customerPhone ?? "No phone on the order"}</p>
              </div>
            ),
          },
          {
            key: "amount",
            header: "Amount",
            render: (row) => (
              <div className="text-xs">
                <p className="text-sm font-semibold">{money(row.amount)}</p>
                <p className="mt-1 text-textMuted">
                  items {money(row.itemsAmount)}
                  {row.deliveryAmount > 0 ? ` + delivery ${money(row.deliveryAmount)}` : ""}
                </p>
                <p className="mt-0.5 text-textMuted">
                  order {money(row.orderTotal)}, already back {money(row.orderRefundedTotal)}
                </p>
              </div>
            ),
          },
          {
            key: "why",
            header: "Why",
            render: (row) => (
              <div className="text-xs">
                <p>{reasonLabel(row.reasonCode)}</p>
                {row.vendorName ? (
                  <p className="mt-1 text-textMuted">One shop only: {row.vendorName}</p>
                ) : null}
                {row.reasonNote ? <p className="mt-1 text-textMuted">“{row.reasonNote}”</p> : null}
              </div>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <div className="space-y-1">
                <StatePill tone={toneForStatus(row.status)} label={row.status} />
                {row.providerReference ? (
                  <p className="text-xs text-textMuted">ref {row.providerReference}</p>
                ) : null}
                {row.failureReason ? (
                  <p className="text-xs text-danger">{row.failureReason}</p>
                ) : null}
              </div>
            ),
          },
          {
            key: "actions",
            header: "",
            render: (row) =>
              ["successful"].includes(row.status) ? (
                <span className="text-xs text-textMuted">
                  {row.confirmedAt ? `Sent ${formatDate(row.confirmedAt)}` : "Done"}
                </span>
              ) : (
                <div className="flex gap-2">
                  <Button onClick={() => setWalleting(row)}>Pay into wallet</Button>
                  <Button variant="secondary" onClick={() => setPaying(row)}>
                    Mark paid
                  </Button>
                  <Button variant="ghost" onClick={() => setFailing(row)}>
                    Failed
                  </Button>
                </div>
              ),
          },
        ]}
        pagination={{
          page: refunds.page,
          pageSize: refunds.pageSize,
          onPageChange: refunds.goToPage,
          hasMore: refunds.hasMore,
          isLoadingPage: refunds.isLoadingPage,
          loadedLabel: `per page, ${refunds.items.length} loaded`,
        }}
      />

      <DirectorySection
        cardTitle="Cancellations awaiting a decision"
        count={cancellations.items.length}
        data={cancellations.items}
        keyExtractor={(row) => row.id}
        isLoading={cancellations.isLoading}
        error={cancellations.error}
        onRetry={cancellations.refresh}
        emptyTitle="No held cancellations"
        emptyDescription="Every cancellation request has been answered."
        columns={[
          {
            key: "order",
            header: "Order",
            render: (row) => (
              <div>
                <p className="font-medium">{row.orderNumber}</p>
                <p className="mt-1 text-xs text-textMuted">
                  {row.customerName}, {money(row.total)}
                </p>
              </div>
            ),
          },
          {
            key: "asked",
            header: "Asked",
            render: (row) => (
              <div className="text-xs">
                <p>{row.requestedAt ? formatDate(row.requestedAt) : "—"}</p>
                <p className="mt-1 text-textMuted">by {row.requestedRole ?? "customer"}</p>
              </div>
            ),
          },
          {
            key: "why",
            header: "Why",
            render: (row) => (
              <div className="text-xs">
                <p>{reasonLabel(row.reasonCode)}</p>
                {row.reasonNote ? <p className="mt-1 text-textMuted">“{row.reasonNote}”</p> : null}
              </div>
            ),
          },
          {
            key: "state",
            header: "Order state",
            render: (row) => (
              <div className="space-y-1">
                <StatePill tone={toneForStatus(row.vendorStage)} label={row.vendorStage} />
                <p className="text-xs text-textMuted">
                  {row.paymentStatus === "paid" ? "Paid" : "Not paid"}
                </p>
              </div>
            ),
          },
          {
            key: "actions",
            header: "",
            render: (row) => (
              <Button variant="secondary" onClick={() => setDeciding(row)}>
                Decide
              </Button>
            ),
          },
        ]}
        pagination={{
          page: cancellations.page,
          pageSize: cancellations.pageSize,
          onPageChange: cancellations.goToPage,
          hasMore: cancellations.hasMore,
          isLoadingPage: cancellations.isLoadingPage,
          loadedLabel: `per page, ${cancellations.items.length} loaded`,
        }}
      />

      {/* Marking paid: the reference is the evidence, so it is required. */}
      <Modal
        open={Boolean(paying)}
        onClose={closeDialogs}
        title={paying ? `Mark ${paying.reference} paid` : ""}
        description={
          paying
            ? `Confirms you sent ${money(paying.amount)} to ${paying.customerName ?? "the customer"}${
                paying.customerPhone ? ` on ${paying.customerPhone}` : ""
              }.`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={closeDialogs} disabled={actionLoading}>
              Cancel
            </Button>
            <Button
              isLoading={actionLoading}
              disabled={providerReference.trim().length < 2}
              onClick={() =>
                paying &&
                run(
                  () => markRefundPaid(token!, paying.id, providerReference.trim(), note.trim() || null),
                  `${paying.reference} recorded as paid`,
                )
              }
            >
              Record as paid
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField
            label="Transfer reference"
            required
            htmlFor="refund-provider-reference"
            helper="From the mobile money or bank transfer you just made. This is the only proof the money moved, so it can't be skipped."
          >
            <input
              id="refund-provider-reference"
              className={inputClass}
              value={providerReference}
              onChange={(event) => setProviderReference(event.target.value)}
              maxLength={120}
              placeholder="e.g. MM240718.1423.A47219"
            />
          </FormField>
          <FormField label="Note" optional htmlFor="refund-note">
            <textarea
              id="refund-note"
              className={`${inputClass} h-20 resize-y`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
            />
          </FormField>
        </div>
      </Modal>

      {/* Paying into the wallet: ODOS moves the money itself, so nothing is typed. */}
      <Modal
        open={Boolean(walleting)}
        onClose={closeDialogs}
        title={walleting ? `Pay ${walleting.reference} into the wallet` : ""}
        description={
          walleting
            ? `Adds ${money(walleting.amount)} to ${walleting.customerName ?? "the customer"}'s ODOS wallet now. They can spend it at checkout straight away.`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={closeDialogs} disabled={actionLoading}>
              Cancel
            </Button>
            <Button
              isLoading={actionLoading}
              onClick={() =>
                walleting &&
                run(
                  () => payRefundToWallet(token!, walleting.id, note.trim() || null),
                  `${walleting.reference} paid into the wallet`,
                )
              }
            >
              Pay into wallet
            </Button>
          </div>
        }
      >
        <FormField label="Note" optional htmlFor="refund-wallet-note">
          <textarea
            id="refund-wallet-note"
            className={`${inputClass} h-20 resize-y`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
          />
        </FormField>
      </Modal>

      <Modal
        open={Boolean(failing)}
        onClose={closeDialogs}
        title={failing ? `${failing.reference} didn't go through` : ""}
        description="The order stays cancelled. The shopper is still owed this money, so the refund can be retried."
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={closeDialogs} disabled={actionLoading}>
              Cancel
            </Button>
            <Button
              variant="danger"
              isLoading={actionLoading}
              disabled={note.trim().length < 2}
              onClick={() =>
                failing &&
                run(
                  () => markRefundFailed(token!, failing.id, note.trim()),
                  `${failing.reference} marked as failed`,
                )
              }
            >
              Mark as failed
            </Button>
          </div>
        }
      >
        <FormField
          label="What went wrong?"
          required
          htmlFor="refund-failure-reason"
          helper="Recorded against the refund so the next person picking it up knows what already failed."
        >
          <textarea
            id="refund-failure-reason"
            className={`${inputClass} h-20 resize-y`}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
          />
        </FormField>
      </Modal>

      <Modal
        open={Boolean(deciding)}
        onClose={closeDialogs}
        title={deciding ? `Cancellation on ${deciding.orderNumber}` : ""}
        description={
          deciding
            ? `${deciding.customerName} asked to cancel: ${reasonLabel(deciding.reasonCode).toLowerCase()}. The vendor hasn't answered.`
            : undefined
        }
        footer={
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="ghost" onClick={closeDialogs} disabled={actionLoading}>
              Close
            </Button>
            <Button
              variant="secondary"
              isLoading={actionLoading}
              disabled={note.trim().length < 2}
              onClick={() =>
                deciding &&
                run(
                  () => decideCancellation(token!, deciding.id, false, note.trim()),
                  `Cancellation on ${deciding.orderNumber} declined`,
                  true,
                )
              }
            >
              Decline
            </Button>
            <Button
              isLoading={actionLoading}
              onClick={() =>
                deciding &&
                run(
                  () => decideCancellation(token!, deciding.id, true, note.trim() || null),
                  `${deciding.orderNumber} cancelled`,
                  true,
                )
              }
            >
              {deciding?.paymentStatus === "paid" ? "Cancel and refund" : "Cancel the order"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="rounded-card border border-line p-3 text-sm text-textMuted">
            {deciding?.paymentStatus === "paid"
              ? `Approving stops the order and opens a refund for ${money(deciding?.total)}. It then appears in the refund list above, to be paid by transfer.`
              : "Approving stops the order. Nothing was paid, so there is nothing to refund."}
          </p>
          <FormField
            label="Note for the customer"
            htmlFor="cancellation-note"
            helper="Required to decline, since the order stays live and they are owed a reason."
          >
            <textarea
              id="cancellation-note"
              className={`${inputClass} h-20 resize-y`}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}

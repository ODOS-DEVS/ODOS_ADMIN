import { CheckCircle2, Wallet, XCircle } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { getRiderPayoutsPage } from "@/api/deliveryAdminApi";
import { RiderPayoutDialogs, type RiderPayoutTarget } from "@/components/delivery/RiderPayoutDialogs";
import { PayoutSenderNote } from "@/components/payouts/PayoutSenderNote";
import { DirectorySection } from "@/components/directory/DirectorySection";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePaginatedAdminList } from "@/hooks/usePaginatedAdminList";
import { usePayoutSender } from "@/hooks/usePayoutSender";
import { useDeliveryOutlet } from "@/pages/delivery/DeliveryLayout";
import type { RiderPayout, RiderPayoutStatus } from "@/types/delivery";
import type { AdminListParams } from "@/types/pagination";
import { PAYOUT_STATUS_META, formatPhone, momoNetworkLabel } from "@/utils/deliveryLabels";
import { formatDate, formatDateTime } from "@/utils/format";
import { formatMoney } from "@/utils/money";

const PAGE_SIZE = 25;

const STATUS_TABS: Array<{ value: RiderPayoutStatus; label: string }> = [
  { value: "pending", label: "Waiting for review" },
  { value: "approved", label: "Approved, not paid" },
  { value: "paid", label: "Paid" },
  { value: "rejected", label: "Rejected" },
];

const EMPTY_COPY: Record<RiderPayoutStatus, { title: string; description: string }> = {
  pending: {
    title: "No payouts waiting",
    description: "When an ODOS rider cashes out their wallet in the Rider app, the request lands here.",
  },
  approved: {
    title: "Nothing waiting to be sent",
    description: "Approved payouts sit here until you send the money and mark them paid.",
  },
  paid: { title: "No paid payouts yet", description: "Payouts you've marked as paid are kept here with their MoMo reference." },
  rejected: { title: "No rejected payouts", description: "Rejected payouts go back to the rider's wallet." },
};

const SUMMARY: Record<RiderPayoutStatus, string> = {
  pending: "Check the number and network, then approve or reject.",
  approved: "Send each one by mobile money, then mark it paid with the transaction ID.",
  paid: "Money that has left ODOS for riders' mobile money.",
  rejected: "The amount went back to the rider's wallet.",
};

/**
 * ODOS riders cashing out what they've earned. Store riders aren't here: their
 * store pays them, so they have nothing in an ODOS wallet.
 *
 * Same two-step flow as vendor payouts. Approve (payouts.approve) holds the
 * money; mark paid (payouts.process) records that someone actually sent it.
 */
export function RiderPayoutsPage() {
  const { token } = useAdminAuth();
  const { can, isLoadingPermissions } = useAdminPermissions();
  const canApprove = can("payouts.approve");
  const canPay = can("payouts.process");
  const { pendingPayouts, refreshPendingPayouts } = useDeliveryOutlet();
  const [status, setStatus] = useState<RiderPayoutStatus>("pending");
  const { sender, setSender } = usePayoutSender();
  const [total, setTotal] = useState<number | null>(null);
  const [target, setTarget] = useState<RiderPayoutTarget | null>(null);

  const loadPage = useCallback(
    async (authToken: string, page: AdminListParams) => {
      const result = await getRiderPayoutsPage(
        authToken,
        { status },
        { limit: page.limit ?? PAGE_SIZE, offset: page.offset ?? 0 },
      );
      if ((page.offset ?? 0) === 0) setTotal(result.total);
      return result;
    },
    [status],
  );

  const list = usePaginatedAdminList<RiderPayout>({
    loadPage,
    getId: (row) => row.id,
    pageSize: PAGE_SIZE,
    enabled: Boolean(token),
    resetKey: status,
  });

  const columns = useMemo<Array<DirectoryColumn<RiderPayout>>>(
    () => [
      {
        key: "rider",
        header: "Rider",
        className: "min-w-[11rem]",
        render: (row) => (
          <div className="min-w-0">
            {row.courierId ? (
              <Link
                to={`/delivery/riders/${row.courierId}`}
                className="truncate font-medium text-ink underline-offset-2 hover:underline"
              >
                {row.riderName}
              </Link>
            ) : (
              <p className="truncate font-medium text-ink">{row.riderName}</p>
            )}
            {row.riderPhone ? <p className="truncate text-xs text-textMuted">{formatPhone(row.riderPhone)}</p> : null}
          </div>
        ),
      },
      {
        key: "amount",
        header: "Amount",
        className: "w-[8rem] whitespace-nowrap text-right [&]:text-right",
        render: (row) => <span className="font-medium tabular-nums text-ink">{formatMoney(row.amount)}</span>,
      },
      {
        key: "momo",
        header: "Send to",
        className: "min-w-[10rem]",
        render: (row) => (
          <div className="min-w-0">
            <p className="tabular-nums text-ink">{formatPhone(row.momoNumber)}</p>
            <p className="truncate text-xs text-textMuted">{momoNetworkLabel(row.network, row.networkRaw)}</p>
          </div>
        ),
      },
      {
        key: "requested",
        header: "Requested",
        className: "w-[9.5rem] whitespace-nowrap",
        render: (row) =>
          row.requestedAt ? <span title={formatDateTime(row.requestedAt)}>{formatDate(row.requestedAt)}</span> : "—",
      },
      {
        key: "status",
        header: "Status",
        className: "min-w-[10rem] max-w-[16rem]",
        render: (row) => (
          <div className="min-w-0">
            <StatePill label={PAYOUT_STATUS_META[row.status].label} tone={PAYOUT_STATUS_META[row.status].tone} />
            {row.status === "rejected" && row.rejectionReason ? (
              <p className="mt-0.5 text-xs text-textMuted [overflow-wrap:anywhere]">{row.rejectionReason}</p>
            ) : null}
            {row.status === "paid" ? (
              <p className="mt-0.5 text-xs text-textMuted [overflow-wrap:anywhere]">
                {row.paidReference ? `Ref ${row.paidReference}` : "No reference recorded"}
                {row.paidAt ? `, ${formatDate(row.paidAt)}` : ""}
                {row.paidFromEnding ? `, from the number ending ${row.paidFromEnding}` : ""}
              </p>
            ) : null}
            {row.reviewedByName && row.status !== "pending" ? (
              <p className="text-xs text-textMuted">By {row.reviewedByName}</p>
            ) : null}
          </div>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        className: "w-[13rem] text-right",
        render: (row) => {
          if (row.status === "pending" && canApprove) {
            return (
              <div className="flex flex-wrap justify-end gap-1.5">
                <Button
                  className="h-8 px-3 text-[13px] max-sm:h-11"
                  leftIcon={<CheckCircle2 className="size-3.5" />}
                  onClick={() => setTarget({ payout: row, action: "approve" })}
                >
                  Approve
                </Button>
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-[13px] max-sm:h-11"
                  leftIcon={<XCircle className="size-3.5" />}
                  onClick={() => setTarget({ payout: row, action: "reject" })}
                >
                  Reject
                </Button>
              </div>
            );
          }
          if (row.status === "approved" && row.youPay) {
            return (
              <div className="flex justify-end">
                <Button
                  className="h-8 px-3 text-[13px] max-sm:h-11"
                  leftIcon={<Wallet className="size-3.5" />}
                  onClick={() => setTarget({ payout: row, action: "pay" })}
                >
                  Mark as paid
                </Button>
              </div>
            );
          }
          if (row.status === "approved" && sender?.payer_id && !sender.is_you) {
            return (
              <span className="block text-right text-[13px] text-textMuted">
                Waiting for {sender.payer_name?.split(" ")[0]}
              </span>
            );
          }
          return <span className="block text-right text-textMuted">—</span>;
        },
      },
    ],
    [canApprove, sender],
  );

  const tabs = STATUS_TABS.map((tab) => ({
    ...tab,
    count: tab.value === "pending" && pendingPayouts !== null ? pendingPayouts : undefined,
  }));

  // Say which step this admin can't take, only on the tab where it matters.
  const missing =
    isLoadingPermissions
      ? null
      : status === "pending" && !canApprove
        ? "Approving or rejecting payouts needs the Approve payouts permission."
        : status === "approved" && !canPay
          ? "Marking a payout as paid needs the Process payouts permission."
          : null;

  return (
    <>
      <div className="mb-4">
        <PayoutSenderNote sender={sender} onChange={(saved) => { setSender(saved); void list.refresh(); }}>
          Riders cash out what they earned from the Rider app. Approve a request first. Then send the money by mobile
          money, and mark it as paid with the transaction ID.
        </PayoutSenderNote>
      </div>

      {missing ? <InlineAlert className="mb-4">{missing}</InlineAlert> : null}

      <DirectorySection
        cardTitle="Rider payouts"
        count={total ?? list.items.length}
        listSummary={SUMMARY[status]}
        cardAction={
          <Button
            variant="secondary"
            onClick={() => {
              void list.refresh();
              void refreshPendingPayouts();
            }}
            isLoading={list.isLoadingPage && !list.isLoading}
          >
            Refresh
          </Button>
        }
        tabs={<SegmentedTabs tabs={tabs} value={status} onChange={setStatus} ariaLabel="Payout status" />}
        columns={columns}
        data={list.items}
        keyExtractor={(row) => row.id}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refresh()}
        emptyTitle={EMPTY_COPY[status].title}
        emptyDescription={EMPTY_COPY[status].description}
        pagination={{
          page: list.page,
          pageSize: PAGE_SIZE,
          onPageChange: list.goToPage,
          hasMore: list.hasMore,
          isLoadingPage: list.isLoadingPage,
          loadedLabel: `${list.items.length} loaded`,
        }}
      />

      <RiderPayoutDialogs
        target={target}
        onClose={() => setTarget(null)}
        onDone={(updated) => {
          const changed = target?.payout;
          setTarget(null);
          // It has left this tab either way; drop it rather than wait for the reload.
          if (changed && (!updated || updated.status !== status)) list.removeItem(changed.id);
          void list.refresh();
          void refreshPendingPayouts();
        }}
      />
    </>
  );
}

export default RiderPayoutsPage;

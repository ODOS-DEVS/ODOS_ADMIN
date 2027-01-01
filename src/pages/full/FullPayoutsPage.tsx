import { Clock3, Eye, Hourglass, Inbox, RefreshCcw, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

import {
  getVendorWithdrawalRequestsPage,
  updateVendorWithdrawalRequest,
} from "@/api/payoutsApi";
import { PayoutSenderNote } from "@/components/payouts/PayoutSenderNote";
import { PayoutDecisionDialogs, type PayoutDecision } from "@/components/payouts/PayoutDecisionDialogs";
import { PayShopDialog } from "@/components/payouts/PayShopDialog";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Modal } from "@/components/ui/Modal";
import { DirectoryPage } from "@/components/directory/DirectoryPage";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { StatePill } from "@/components/directory/StatePill";
import { labelForStatus, toneForStatus } from "@/components/directory/statusTone";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useInfiniteAdminList } from "@/hooks/useInfiniteAdminList";
import { usePayoutSender } from "@/hooks/usePayoutSender";
import { useToast } from "@/hooks/useToast";
import type { AdminVendorWithdrawalRequest, VendorWithdrawalStatus } from "@/types";
import { formatPhone } from "@/utils/deliveryLabels";
import { formatMoney } from "@/utils/money";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { loadedCaption } from "@/utils/paginationUi";

type StatusFilter = "all" | VendorWithdrawalStatus;

const statusOptions: Array<{ label: string; value: VendorWithdrawalStatus }> = [
  { label: "Pending", value: "pending" },
  { label: "Approved", value: "approved" },
  { label: "Processing", value: "processing" },
  { label: "Failed", value: "failed" },
  { label: "Rejected", value: "rejected" },
  { label: "Paid", value: "paid" },
];

import { DetailField, DetailFields, DetailSection, DetailStack } from "@/components/ui/DetailList";

function nextStatusOptions(
  request: AdminVendorWithdrawalRequest,
): Array<{ label: string; value: VendorWithdrawalStatus }> {
  if (request.status === "pending") {
    return [
      { label: "Pending", value: "pending" },
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
    ];
  }
  if (request.status === "approved") {
    return [
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
    ];
  }
  return [{ label: request.status.replace(/_/g, " "), value: request.status }];
}

export function FullPayoutsPage() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const isMainPayoutsRoute =
    location.pathname === "/payouts" || location.pathname === "/payouts/full";
  const {
    items: requests,
    isLoading,
    page,
    pageSize,
    isLoadingPage,
    hasMore,
    error,
    goToPage,
    refresh,
    replaceItem,
  } = useInfiniteAdminList({
    loadPage: getVendorWithdrawalRequestsPage,
    getId: (request) => request.id,
  });
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedRequest, setSelectedRequest] =
    useState<AdminVendorWithdrawalRequest | null>(null);
  const [draftStatus, setDraftStatus] =
    useState<VendorWithdrawalStatus>("pending");
  const [draftAdminNote, setDraftAdminNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [quickActionId, setQuickActionId] = useState<string | null>(null);
  const [paying, setPaying] = useState<AdminVendorWithdrawalRequest | null>(null);
  const [deciding, setDeciding] = useState<PayoutDecision | null>(null);
  const { sender, setSender } = usePayoutSender();

  useEffect(() => {
    const requestedStatus = searchParams.get("status");
    if (
      requestedStatus === "pending" ||
      requestedStatus === "approved" ||
      requestedStatus === "paid"
    ) {
      setStatusFilter(requestedStatus);
    }
  }, [searchParams]);

  const filteredRequests = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesStatus =
        statusFilter === "all" ? true : request.status === statusFilter;
      if (!matchesStatus) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const haystack = [
        request.vendorName,
        request.vendorEmail,
        request.storeName ?? "",
        request.payoutProvider ?? "",
        request.payoutAccountName,
        request.payoutAccountNumberMasked,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [query, requests, statusFilter]);

  const summary = useMemo(() => {
    const pendingCount = requests.filter(
      (request) => request.status === "pending",
    ).length;
    const paidTotal = requests.reduce((sum, request) => {
      if (request.status !== "paid") {
        return sum;
      }
      return sum + request.amount;
    }, 0);
    // Pending ones still need a decision, so they aren't awaiting payout yet.
    const approvedTotal = requests.reduce(
      (sum, request) => (request.status === "approved" ? sum + request.amount : sum),
      0,
    );

    return {
      total: requests.length,
      pendingCount,
      paidTotal,
      approvedTotal,
    };
  }, [requests]);

  function openRequest(request: AdminVendorWithdrawalRequest) {
    setSelectedRequest(request);
    setDraftStatus(request.status);
    setDraftAdminNote(request.adminNote ?? "");
  }

  async function handleSave() {
    if (!token || !selectedRequest) {
      return;
    }
    if (draftStatus === "rejected") {
      setDeciding({ request: selectedRequest, action: "reject", note: draftAdminNote });
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateVendorWithdrawalRequest(
        token,
        selectedRequest.id,
        {
          status: draftStatus,
          adminNote: draftAdminNote.trim() || null,
        },
      );
      replaceItem(updated);
      setSelectedRequest(updated);
      showToast({
        title: "Withdrawal updated",
        description: `${updated.vendorName} is now marked ${updated.status}.`,
        tone: "success",
      });
    } catch (updateError) {
      showToast({
        title: "Unable to update withdrawal",
        description:
          updateError instanceof Error
            ? updateError.message
            : "Please try again.",
        tone: "error",
      });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleQuickUpdate(
    request: AdminVendorWithdrawalRequest,
    status: VendorWithdrawalStatus,
  ) {
    if (!token) {
      return;
    }

    setQuickActionId(request.id);
    try {
      const updated = await updateVendorWithdrawalRequest(token, request.id, {
        status,
        adminNote: request.adminNote ?? null,
      });
      replaceItem(updated);
      if (selectedRequest?.id === request.id) {
        setSelectedRequest(updated);
        setDraftStatus(updated.status);
      }
      showToast({
        title: status === "approved" ? "Withdrawal approved" : "Withdrawal updated",
        description: `${updated.vendorName} is now marked ${updated.status}.`,
        tone: "success",
      });
    } catch (updateError) {
      showToast({
        title: "Unable to update withdrawal",
        description:
          updateError instanceof Error
            ? updateError.message
            : "Please try again.",
        tone: "error",
      });
    } finally {
      setQuickActionId(null);
    }
  }

  const columns = useMemo<Array<DirectoryColumn<AdminVendorWithdrawalRequest>>>(
    () => [
      {
        key: "vendor",
        header: "Vendor",
        sortable: true,
        className: "min-w-[12rem] max-w-[16rem]",
        render: (request) => (
          <div className="min-w-0">
            <p className="truncate text-ink">{request.vendorName}</p>
            <p className="truncate text-[12.5px] text-textMuted">{request.vendorEmail}</p>
          </div>
        ),
      },
      {
        key: "store",
        header: "Shop",
        className: "min-w-[9rem] max-w-[13rem]",
        render: (request) => (
          <p className="truncate text-sm text-textStrong">
            {request.storeName ?? "Shop not linked"}
          </p>
        ),
      },
      {
        key: "amount",
        header: "Amount",
        sortable: true,
        className: "w-[8rem] whitespace-nowrap text-right",
        render: (request) => (
          <p className="text-right tabular-nums text-ink">
            {request.currency === "GHS" ? formatMoney(request.amount) : `${request.currency} ${request.amount.toFixed(2)}`}
          </p>
        ),
      },
      {
        key: "created",
        header: "Requested",
        sortable: true,
        className: "w-[9rem] whitespace-nowrap text-sm text-textMuted",
        render: (request) => formatDateTime(request.createdAt),
      },
      {
        key: "status",
        header: "Status",
        className: "min-w-[10.5rem]",
        render: (request) => (
          <div className="min-w-0">
            <StatePill label={labelForStatus(request.status)} tone={toneForStatus(request.status)} />
            {request.payoutReference ? (
              <p className="mt-0.5 text-xs text-textMuted [overflow-wrap:anywhere]">Ref {request.payoutReference}</p>
            ) : null}
          </div>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        className: "w-[19rem] text-right",
        render: (request) => (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {request.status === "pending" ? (
              <>
                <Button
                  variant="primary"
                  className="h-8 px-3 text-[13px]"
                  isLoading={quickActionId === request.id}
                  onClick={() => void handleQuickUpdate(request, "approved")}
                >
                  Approve
                </Button>
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-[13px]"
                  isLoading={quickActionId === request.id}
                  onClick={() => setDeciding({ request, action: "reject" })}
                >
                  Reject
                </Button>
              </>
            ) : null}
            {request.status === "approved" ? (
              <>
                {request.youPay ? (
                  <Button className="h-8 px-3 text-[13px]" onClick={() => setPaying(request)}>
                    Pay this shop
                  </Button>
                ) : sender?.payer_id ? (
                  <span className="text-[13px] text-textMuted">Waiting for {sender.payer_name?.split(" ")[0]}</span>
                ) : null}
                {sender?.automatic_ready && request.youPay ? (
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-[13px]"
                    onClick={() => setDeciding({ request, action: "paystack" })}
                  >
                    Send via Paystack
                  </Button>
                ) : null}
              </>
            ) : null}
            <Button
              variant="ghost"
              className="size-8 px-0 text-textMuted"
              aria-label="Review request"
              title="Review request"
              onClick={() => openRequest(request)}
            >
              <Eye className="size-4" />
            </Button>
          </div>
        ),
      },
    ],
    [quickActionId, sender],
  );

  return (
    <DirectoryPage
      eyebrow="Payouts"
      title="Payouts"
      description="Review cash-out requests, approve or reject them, then confirm payout once the vendor has been paid."
      backRoute={isMainPayoutsRoute ? "/dashboard" : "/payouts"}
      onRefresh={() => void refresh()}
      refreshing={isLoading}
      metrics={[
        { label: "Total requests", value: summary.total.toLocaleString(), icon: Inbox, caption: loadedCaption(hasMore, "All time") },
        { label: "Pending review", value: summary.pendingCount.toLocaleString(), icon: Clock3, tone: "warning", caption: loadedCaption(hasMore, "Waiting on a decision") },
        { label: "Awaiting payout", value: formatCurrency(summary.approvedTotal), icon: Hourglass, tone: "info", caption: loadedCaption(hasMore, "Approved, not yet sent") },
        { label: "Paid out", value: formatCurrency(summary.paidTotal), icon: Wallet, tone: "success", caption: loadedCaption(hasMore, "Sent to shops") },
      ]}
      notice={
        <PayoutSenderNote sender={sender} onChange={(saved) => { setSender(saved); void refresh(); }}>
          Approve a request first. Then send the money by mobile money or bank transfer, and mark it as paid with the
          transaction ID. That takes it out of the shop&apos;s wallet and tells the shop.
        </PayoutSenderNote>
      }
      search={
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Vendor, store, provider or account"
        />
      }
      filters={
        <FilterSelect
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
          options={[{ label: "All statuses", value: "all" }, ...statusOptions]}
        />
      }
      cardTitle="Withdrawal queue"
      count={filteredRequests.length}
      columns={columns}
      data={filteredRequests}
      keyExtractor={(request) => request.id}
      isLoading={isLoading}
      error={error}
      onRetry={() => void refresh()}
      emptyTitle="No withdrawal requests"
      emptyDescription="Vendor cash-out requests appear here for review."
      pagination={{ page, pageSize, onPageChange: goToPage, hasMore, isLoadingPage, loadedLabel: `per page, ${requests.length} loaded` }}
    >
      <Modal
        open={Boolean(selectedRequest)}
        onClose={() => {
          if (!isSaving) {
            setSelectedRequest(null);
          }
        }}
        title={
          selectedRequest
            ? `Withdrawal, ${selectedRequest.vendorName}`
            : "Vendor withdrawal"
        }
        description="Review the payout details, current wallet balances, and the request note before updating the withdrawal status."
        size="xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              onClick={() => setSelectedRequest(null)}
              disabled={isSaving}
            >
              Close
            </Button>
            <Button
              leftIcon={<RefreshCcw className="size-4" />}
              onClick={() => void handleSave()}
              isLoading={isSaving}
              disabled={
                !selectedRequest ||
                ["paid", "processing", "rejected", "failed"].includes(
                  selectedRequest.status,
                )
              }
            >
              Save update
            </Button>
          </div>
        }
      >
        {selectedRequest ? (
          <DetailStack>
            <DetailSection title="Withdrawal">
              <DetailFields columns={2}>
              <DetailField label="Vendor" value={selectedRequest.vendorName} />
              <DetailField label="Shop" value={selectedRequest.storeName ?? "Shop not linked"} />
              <DetailField label="Requested amount" value={`${selectedRequest.currency} ${selectedRequest.amount.toFixed(2)}`} />
              <DetailField label="Current status" value={selectedRequest.status.replace(/_/g, " ")} />
              <DetailField label="Available balance" value={`${selectedRequest.currency} ${selectedRequest.walletAvailableBalance.toFixed(2)}`} />
              <DetailField label="Held for withdrawals" value={`${selectedRequest.currency} ${selectedRequest.walletPendingWithdrawalBalance.toFixed(2)}`} />
              <DetailField label="Payout method" value={selectedRequest.payoutMethodType.replace(/_/g, " ")} />
              <DetailField label="Requested on" value={formatDateTime(selectedRequest.createdAt)} />
              </DetailFields>
            </DetailSection>

            <DetailSection title="Where to pay">
              <DetailFields columns={2}>
              <DetailField label="Account name" value={selectedRequest.payoutAccountName} />
              <DetailField
                label="Account number"
                value={formatPhone(selectedRequest.payoutAccountNumber ?? selectedRequest.payoutAccountNumberMasked)}
              />
              <DetailField
                label="Provider"
                value={selectedRequest.payoutProvider ?? "Not specified"}
              />
              <DetailField
                label="Transaction ID"
                value={selectedRequest.payoutReference ?? selectedRequest.paystackTransferReference ?? "Not paid yet"}
              />
              <DetailField
                label="Reviewed by"
                value={selectedRequest.reviewedByName ?? "Not reviewed yet"}
              />
              {selectedRequest.paidFromEnding ? (
                <DetailField label="Paid from" value={`Number ending ${selectedRequest.paidFromEnding}`} />
              ) : null}
              </DetailFields>
            </DetailSection>

            {selectedRequest.paystackTransferCode ? (
              <DetailSection title="Paystack transfer">
              <DetailFields columns={2}>
                <DetailField
                  label="Transfer code"
                  value={selectedRequest.paystackTransferCode}
                />
                <DetailField
                  label="Transfer started"
                  value={
                    selectedRequest.transferInitiatedAt
                      ? formatDateTime(selectedRequest.transferInitiatedAt)
                      : "Not started yet"
                  }
                />
              </DetailFields>
              </DetailSection>
            ) : null}

            {selectedRequest.note ? (
              <DetailSection title="Vendor note">
                <p className="text-sm leading-relaxed text-textStrong">{selectedRequest.note}</p>
              </DetailSection>
            ) : null}

            {selectedRequest.transferFailureReason ? (
              <DetailSection title="Transfer failure">
                <p className="text-sm leading-relaxed text-danger">{selectedRequest.transferFailureReason}</p>
              </DetailSection>
            ) : null}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px,1fr]">
              <div>
                <label className="mb-2 block text-xs text-textMuted">
                  Update status
                </label>
                <FilterSelect
                  value={draftStatus}
                  onChange={(event) =>
                    setDraftStatus(event.target.value as VendorWithdrawalStatus)
                  }
                  options={nextStatusOptions(selectedRequest)}
                  disabled={
                    ["paid", "processing", "rejected", "failed"].includes(
                      selectedRequest.status,
                    )
                  }
                />
              </div>
              <div>
                <label className="mb-2 block text-xs text-textMuted">
                  Admin note
                </label>
                <textarea
                  value={draftAdminNote}
                  onChange={(event) => setDraftAdminNote(event.target.value)}
                  rows={4}
                  className="app-textarea min-h-[120px]"
                  placeholder="Explain the approval, rejection, retry, or payout decision."
                  disabled={
                    ["paid", "processing", "rejected", "failed"].includes(
                      selectedRequest.status,
                    )
                  }
                />
              </div>
            </div>
          </DetailStack>
        ) : null}
      </Modal>
      <PayShopDialog
        request={paying}
        sender={sender}
        onClose={() => setPaying(null)}
        onPaid={(updated) => {
          replaceItem(updated);
          if (selectedRequest?.id === updated.id) setSelectedRequest(updated);
        }}
      />
      <PayoutDecisionDialogs
        decision={deciding}
        onClose={() => setDeciding(null)}
        onDone={(updated) => {
          replaceItem(updated);
          if (selectedRequest?.id === updated.id) openRequest(updated);
        }}
      />
    </DirectoryPage>
  );
}

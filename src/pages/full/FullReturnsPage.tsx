import { ArrowRight, CheckCircle2, Clock3, Eye, PackageOpen, RefreshCcw, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getReturnRequestsPage, updateReturnRequest } from "@/api/ordersApi";
import { WaiveReturnField } from "@/components/returns/WaiveReturnField";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { DetailField, DetailFields, DetailSection, DetailStack } from "@/components/ui/DetailList";
import { Modal } from "@/components/ui/Modal";
import { DirectoryPage } from "@/components/directory/DirectoryPage";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { StatePill } from "@/components/directory/StatePill";
import { labelForStatus, toneForStatus } from "@/components/directory/statusTone";
import {
  TABLE_ACTIONS_COLUMN_CLASS,
  TableActionBar,
  TableActionBarItem,
  TableActionsCell,
} from "@/components/ui/IconButton";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useInfiniteAdminList } from "@/hooks/useInfiniteAdminList";
import { useQueueSearchParams } from "@/hooks/useQueueSearchParams";
import { useToast } from "@/hooks/useToast";
import type { AdminReturnRequest } from "@/types";
import { formatCurrency, formatDateTime } from "@/utils/format";
import { resolveAdminMediaUrl } from "@/utils/media";
import { loadedCaption } from "@/utils/paginationUi";
import {
  OPEN_RETURN_STATUSES,
  RETURN_STATUS_OPTIONS,
  RETURN_STATUS_VALUES,
  isReturnClosed,
  needsReturnWaiver,
  returnConfirmText,
  returnStatusOptionsFor,
} from "@/utils/returnStatus";

export function FullReturnsPage() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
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
    loadPage: getReturnRequestsPage,
    getId: (request) => request.id,
  });
  const {
    query,
    setQuery,
    statusFilter,
    setStatusFilter,
    queueFilter,
  } = useQueueSearchParams({
    statusValues: RETURN_STATUS_VALUES,
  });
  const [selectedRequest, setSelectedRequest] = useState<AdminReturnRequest | null>(null);
  const [draftStatus, setDraftStatus] = useState<AdminReturnRequest["status"]>("requested");
  const [draftAdminNote, setDraftAdminNote] = useState("");
  const [draftRefundAmount, setDraftRefundAmount] = useState("");
  const [waiveReturn, setWaiveReturn] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const filteredRequests = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return requests.filter((request) => {
      const matchesQueue =
        queueFilter !== "open" ? true : OPEN_RETURN_STATUSES.includes(request.status);
      const matchesStatus =
        statusFilter === "all" ? true : request.status === statusFilter;
      if (!matchesQueue || !matchesStatus) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      const haystack = [
        request.orderNumber,
        request.productTitle,
        request.storeName,
        request.customerName,
        request.customerEmail,
        request.reason,
        request.details ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [query, queueFilter, requests, statusFilter]);

  const summary = useMemo(() => {
    const openCount = requests.filter((request) =>
      OPEN_RETURN_STATUSES.includes(request.status),
    ).length;
    const resolvedCount = requests.filter((request) =>
      isReturnClosed(request.status),
    ).length;
    const refundedTotal = requests.reduce(
      (sum, request) => sum + (request.status === "refunded" ? request.refundAmount ?? 0 : 0),
      0,
    );

    return {
      total: requests.length,
      openCount,
      resolvedCount,
      refundedTotal,
    };
  }, [requests]);

  function openRequest(request: AdminReturnRequest) {
    setSelectedRequest(request);
    setDraftStatus(request.status);
    setDraftAdminNote(request.adminNote ?? "");
    setWaiveReturn(false);
    setDraftRefundAmount(
      request.refundAmount !== null && request.refundAmount !== undefined
        ? String(request.refundAmount)
        : "",
    );
  }

  const isClosed = selectedRequest ? isReturnClosed(selectedRequest.status) : false;
  const needsWaiver = selectedRequest ? needsReturnWaiver(selectedRequest.status, draftStatus) : false;

  function requestSave() {
    if (!selectedRequest) {
      return;
    }

    const nextRefundAmount =
      draftRefundAmount.trim().length > 0 ? Number(draftRefundAmount) : null;
    if (nextRefundAmount !== null && Number.isNaN(nextRefundAmount)) {
      showToast({
        title: "Invalid refund amount",
        description: "Enter a valid number before saving this request.",
        tone: "error",
      });
      return;
    }

    setConfirmSaveOpen(true);
  }

  async function handleSave() {
    if (!token || !selectedRequest) {
      return;
    }

    const nextRefundAmount =
      draftRefundAmount.trim().length > 0 ? Number(draftRefundAmount) : null;

    setActionLoading(true);
    try {
      const updated = await updateReturnRequest(token, selectedRequest.id, {
        status: draftStatus,
        adminNote: draftAdminNote.trim() || null,
        refundAmount: nextRefundAmount,
        waiveReturn: needsWaiver && waiveReturn,
      });
      replaceItem(updated);
      openRequest(updated);
      setConfirmSaveOpen(false);
      showToast({
        title: "Return request updated",
        description: `${updated.productTitle} is now marked "${labelForStatus(updated.status)}".`,
        tone: "success",
      });
    } catch (updateError) {
      showToast({
        title: "Unable to update request",
        description: updateError instanceof Error ? updateError.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  }

  const columns = useMemo<Array<DirectoryColumn<AdminReturnRequest>>>(
    () => [
      {
        key: "request",
        header: "Request",
        sortable: true,
        className: "min-w-[14rem] max-w-[20rem]",
        render: (request) => {
          const variant = [request.selectedColor, request.selectedSize].filter(Boolean).join(", ");
          return (
            <div className="min-w-0">
              <p className="truncate font-medium text-textStrong">{request.productTitle}</p>
              <p className="truncate text-xs text-textMuted">
                <span className="font-mono">{request.orderNumber}</span>, {request.requestType},
                {" "}Qty {request.quantity}
                {variant ? `, ${variant}` : ""}
              </p>
            </div>
          );
        },
      },
      {
        key: "customer",
        header: "Customer",
        className: "min-w-[11rem] max-w-[15rem]",
        render: (request) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-textStrong">{request.customerName}</p>
            <p className="truncate text-xs text-textMuted">{request.customerEmail}</p>
          </div>
        ),
      },
      {
        key: "store",
        header: "Shop",
        className: "min-w-[9rem] max-w-[12rem]",
        render: (request) => (
          <p className="truncate text-sm text-textStrong">{request.storeName}</p>
        ),
      },
      {
        key: "refund",
        header: "Refund",
        sortable: true,
        className: "w-[7.5rem] whitespace-nowrap",
        render: (request) =>
          request.refundAmount ? (
            <p className="font-semibold tabular-nums text-textStrong">
              {formatCurrency(request.refundAmount)}
            </p>
          ) : (
            <span className="text-sm text-textSubtle">—</span>
          ),
      },
      {
        key: "created",
        header: "Created",
        sortable: true,
        className: "w-[9rem] whitespace-nowrap text-sm text-textMuted",
        render: (request) => formatDateTime(request.createdAt),
      },
      {
        key: "status",
        header: "Status",
        className: "w-[9rem]",
        render: (request) => (
          <StatePill
            label={labelForStatus(request.status)}
            tone={toneForStatus(request.status)}
          />
        ),
      },
      {
        key: "actions",
        header: "Action",
        className: TABLE_ACTIONS_COLUMN_CLASS,
        render: (request) => (
          <TableActionsCell>
            <TableActionBar>
              <TableActionBarItem label="Preview request" onClick={() => openRequest(request)}>
                <Eye className="size-4 shrink-0" strokeWidth={2} />
              </TableActionBarItem>
              <TableActionBarItem
                label="Open dossier"
                onClick={() => navigate(`/returns/full/${request.id}`)}
              >
                <ArrowRight className="size-4 shrink-0" strokeWidth={2} />
              </TableActionBarItem>
            </TableActionBar>
          </TableActionsCell>
        ),
      },
    ],
    [navigate],
  );

  return (
    <DirectoryPage
      eyebrow="Returns"
      title="Returns"
      description="Every return, refund and exchange case across the platform."
      backRoute="/returns"
      onRefresh={() => void refresh()}
      refreshing={isLoading}
      metrics={[
        {
          label: "Total requests",
          value: summary.total.toLocaleString(),
          icon: PackageOpen,
          caption: loadedCaption(hasMore, "All time"),
        },
        {
          label: "Open",
          value: summary.openCount.toLocaleString(),
          icon: Clock3,
          tone: "warning",
          caption: loadedCaption(hasMore, "Not finished yet"),
        },
        {
          label: "Resolved",
          value: summary.resolvedCount.toLocaleString(),
          icon: CheckCircle2,
          tone: "success",
          caption: loadedCaption(hasMore, "Closed cases"),
        },
        {
          label: "Refunded",
          value: formatCurrency(summary.refundedTotal),
          icon: Wallet,
          tone: "info",
          caption: loadedCaption(hasMore, "Returned to shoppers"),
        },
      ]}
      search={
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Order, product, shopper or reason"
        />
      }
      filters={
        <FilterSelect
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          options={[{ label: "All statuses", value: "all" }, ...RETURN_STATUS_OPTIONS]}
        />
      }
      cardTitle="Return queue"
      count={filteredRequests.length}
      columns={columns}
      data={filteredRequests}
      keyExtractor={(request) => request.id}
      isLoading={isLoading}
      error={error}
      onRetry={() => void refresh()}
      emptyTitle="No return requests yet"
      emptyDescription="Return, refund and exchange requests appear here for review."
      pagination={{
        page,
        pageSize,
        onPageChange: goToPage,
        hasMore,
        isLoadingPage,
        loadedLabel: `per page, ${requests.length} loaded`,
      }}
    >
      <Modal
        open={Boolean(selectedRequest)}
        onClose={() => {
          if (!actionLoading) {
            setSelectedRequest(null);
          }
        }}
        title={selectedRequest ? `${selectedRequest.requestType}, ${selectedRequest.orderNumber}` : "Return request"}
        description="Review the request context, then update the case status, note, and refund amount if needed."
        size="xl"
        footer={
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              onClick={() => setSelectedRequest(null)}
              disabled={actionLoading}
            >
              Close
            </Button>
            <Button
              leftIcon={<RefreshCcw className="size-4" />}
              onClick={requestSave}
              isLoading={actionLoading}
              disabled={isClosed || (needsWaiver && !waiveReturn)}
            >
              Save update
            </Button>
          </div>
        }
      >
        {selectedRequest ? (
          <DetailStack>
            <DetailSection title="Request summary">
              <DetailFields columns={2}>
                <DetailField label="Product" value={selectedRequest.productTitle} />
                <DetailField
                  label="Variant"
                  value={
                    [selectedRequest.selectedColor, selectedRequest.selectedSize]
                      .filter(Boolean)
                      .join(", ") || "—"
                  }
                />
                <DetailField label="Shop" value={selectedRequest.storeName} />
                <DetailField label="Customer" value={selectedRequest.customerName} />
                <DetailField label="Email" value={selectedRequest.customerEmail} />
                <DetailField label="Current status" value={labelForStatus(selectedRequest.status)} />
                <DetailField label="Reason" value={selectedRequest.reason} />
                <DetailField label="Requested on" value={formatDateTime(selectedRequest.createdAt)} />
                <DetailField
                  label="Resolved on"
                  value={selectedRequest.resolvedAt ? formatDateTime(selectedRequest.resolvedAt) : "Still open"}
                />
              </DetailFields>
            </DetailSection>

            {selectedRequest.productImageUrl || selectedRequest.evidenceImageUrls?.length ? (
              <DetailSection title="Visual evidence">
                {selectedRequest.productImageUrl ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-textMuted">Ordered item</p>
                    <img
                      src={resolveAdminMediaUrl(selectedRequest.productImageUrl) ?? undefined}
                      alt={selectedRequest.productTitle}
                      className="size-28 rounded-lg object-cover ring-1 ring-line/80"
                    />
                  </div>
                ) : null}

                {selectedRequest.evidenceImageUrls?.length ? (
                  <div className={selectedRequest.productImageUrl ? "mt-6 space-y-2" : "space-y-2"}>
                    <p className="text-xs font-medium text-textMuted">Customer uploads</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {selectedRequest.evidenceImageUrls.map((imageUrl, index) => (
                        <a
                          key={`${selectedRequest.id}-${index}`}
                          href={resolveAdminMediaUrl(imageUrl) ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-lg ring-1 ring-line/80"
                        >
                          <img
                            src={resolveAdminMediaUrl(imageUrl) ?? undefined}
                            alt={`Evidence ${index + 1}`}
                            className="aspect-[4/3] w-full object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                ) : null}
              </DetailSection>
            ) : null}

            <DetailSection title="Customer context">
              <p className="text-sm leading-relaxed text-textStrong">
                {selectedRequest.details?.trim() || "No extra details were provided with this request."}
              </p>
            </DetailSection>

            <DetailSection title="Admin update" description="Notes, status, and refund amount for this case.">
              <div className="grid grid-cols-1 gap-8 xl:grid-cols-[1.15fr_0.85fr]">
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-textStrong">Admin note</label>
                  <textarea
                    className="app-textarea min-h-[140px]"
                    value={draftAdminNote}
                    onChange={(event) => setDraftAdminNote(event.target.value)}
                    placeholder="Capture the decision, any conditions, or the next step for the shopper and support team."
                  />
                </div>

                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-textStrong">Next status</label>
                    <select
                      className="app-select"
                      value={draftStatus}
                      disabled={isClosed}
                      onChange={(event) => {
                        setDraftStatus(event.target.value);
                        setWaiveReturn(false);
                      }}
                    >
                      {returnStatusOptionsFor(selectedRequest.status).map((option) => (
                        <option key={option.value} value={option.value} className="bg-panel">
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {isClosed ? (
                      <p className="text-xs text-textMuted">This return is closed and can&apos;t be changed again.</p>
                    ) : null}
                  </div>
                  {needsWaiver ? <WaiveReturnField checked={waiveReturn} onChange={setWaiveReturn} /> : null}

                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-textStrong">Refund amount</label>
                    <input
                      className="app-input"
                      type="number"
                      min="0"
                      step="0.01"
                      max={selectedRequest.refundAmount ?? undefined}
                      value={draftRefundAmount}
                      onChange={(event) => setDraftRefundAmount(event.target.value)}
                      placeholder="0.00"
                    />
                    <p className="text-xs leading-relaxed text-textMuted">
                      Set this when the case is being refunded. Leave it blank for exchange-only handling.
                      {/* BIZ-005: the API caps a refund at what was paid for the
                          units (less their discount share), and refuses more with 400. */}
                      {selectedRequest.refundAmount != null
                        ? ` The request is for ${formatCurrency(selectedRequest.refundAmount)}, which is what was paid for these units. ODOS won't refund more than was paid.`
                        : ""}
                    </p>
                  </div>
                </div>
              </div>
            </DetailSection>
          </DetailStack>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={() => void handleSave()}
        title="Confirm return update"
        description={
          selectedRequest ? returnConfirmText(selectedRequest, draftStatus, draftRefundAmount) : ""
        }
        confirmLabel="Save update"
        confirmVariant={draftStatus === "rejected" ? "danger" : "primary"}
        isLoading={actionLoading}
      />
    </DirectoryPage>
  );
}

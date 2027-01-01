import { Check, Eye, EyeOff, RotateCcw, Store, UserRound, X } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  getReportsPage,
  resolveReport,
  type AdminReport,
  type ReportAction,
  type ReportTarget,
  type ReportView,
} from "@/api/reportsApi";
import { DirectoryPage } from "@/components/directory/DirectoryPage";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill, type StateTone } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { DetailField, DetailFields, DetailSection, DetailStack } from "@/components/ui/DetailList";
import {
  TABLE_ACTIONS_COLUMN_CLASS_WIDE,
  TableActionBar,
  TableActionBarItem,
  TableActionsCell,
} from "@/components/ui/IconButton";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePaginatedAdminList } from "@/hooks/usePaginatedAdminList";
import { useToast } from "@/hooks/useToast";
import { formatDateTime } from "@/utils/format";
import { resolveAdminMediaUrl } from "@/utils/media";

const TARGET_LABEL: Record<ReportTarget, string> = {
  chat_message: "Chat message",
  chat_thread: "Chat",
  review: "Product review",
  service_review: "Service review",
  store: "Shop",
  product: "Product",
  service: "Service",
};

/** Same words the person reporting chose from. */
const REASON_LABEL: Record<string, string> = {
  rude: "Rude or threatening",
  scam: "Scam or fraud",
  sexual_or_violent: "Sexual or violent",
  misleading: "Fake or misleading",
  not_allowed: "Shouldn't be sold here",
  private_details: "Shares private details",
  spam: "Spam",
  other: "Something else",
};

/** What Hide does to each. A chat or a shop has nothing to hide: suspend the account or the shop. */
const HIDE: Partial<Record<ReportTarget, { label: string; effect: string }>> = {
  chat_message: { label: "Remove message", effect: "It leaves the chat for both people. This can't be undone." },
  review: { label: "Hide review", effect: "It leaves the product page and the rating." },
  service_review: { label: "Hide review", effect: "It leaves the service page and the rating." },
  product: { label: "Hide product", effect: "Shoppers can't see or buy it until it is shown again on its own page." },
  service: { label: "Take service down", effect: "Nobody can book it. The provider can correct it and send it for review again. Booked jobs carry on." },
};

const STATUS: Record<AdminReport["status"], { label: string; tone: StateTone }> = {
  open: { label: "Open", tone: "warning" },
  dismissed: { label: "Dismissed", tone: "neutral" },
  hidden: { label: "Content hidden", tone: "success" },
  handled: { label: "Dealt with", tone: "success" },
};

const DONE: Record<ReportAction, string> = {
  dismiss: "Report dismissed",
  hide: "Content hidden",
  handled: "Report closed",
  restore: "Review shown again",
};

function preview(report: AdminReport) {
  const { messages, title, body } = report.snapshot;
  if (messages) {
    const last = messages.at(-1);
    if (!last) return "No messages";
    return last.body || last.attachment_name || "Attachment";
  }
  return body || title || "No text";
}

function Snapshot({ report }: { report: AdminReport }) {
  const { title, body, reply, rating, price, images = [], messages } = report.snapshot;
  if (messages) {
    if (messages.length === 0) return <p className="text-sm text-textMuted">No messages had been sent.</p>;
    return (
      <ol className="divide-y divide-lineSoft">
        {messages.map((message, index) => {
          const file = resolveAdminMediaUrl(message.attachment_url);
          return (
            <li key={`${message.sent_at}-${index}`} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3 text-xs text-textMuted">
                <span className="font-medium text-ink">
                  {message.from_reporter ? report.reporter_name : (report.reported_user_name ?? "The other person")}
                </span>
                <time dateTime={message.sent_at}>{formatDateTime(message.sent_at)}</time>
              </div>
              {message.body ? (
                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-textStrong">
                  {message.body}
                </p>
              ) : null}
              {file ? (
                <a href={file} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm text-ink underline">
                  {message.attachment_name || "Open attachment"}
                </a>
              ) : null}
            </li>
          );
        })}
      </ol>
    );
  }
  return (
    <div className="space-y-3 text-sm leading-relaxed text-textStrong">
      {title ? <p className="font-medium">{title}</p> : null}
      {typeof rating === "number" ? <p>Rated {rating} out of 5</p> : null}
      {typeof price === "number" ? <p>Price GH₵{price.toFixed(2)}</p> : null}
      {body ? <p className="whitespace-pre-wrap break-words">{body}</p> : null}
      {reply ? <p className="whitespace-pre-wrap break-words text-textMuted">Shop's reply: {reply}</p> : null}
      {images.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {images.map((image, index) => (
            <a key={image} href={resolveAdminMediaUrl(image) ?? image} target="_blank" rel="noreferrer">
              <img
                src={resolveAdminMediaUrl(image) ?? image}
                alt={`Photo ${index + 1} from the report`}
                className="size-20 rounded-control border border-line object-cover"
              />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** What people reported, and what was done about it. */
export function FullReportsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { canAccessRoute, deniedReason } = useAdminPermissions();
  const navigate = useNavigate();
  const [view, setView] = useState<ReportView>("open");
  const [selected, setSelected] = useState<AdminReport | null>(null);
  const [running, setRunning] = useState<ReportAction | null>(null);

  const loadPage = useCallback<Parameters<typeof usePaginatedAdminList<AdminReport>>[0]["loadPage"]>(
    (authToken, params) => getReportsPage(authToken, view, params),
    [view],
  );
  const { items, isLoading, page, pageSize, isLoadingPage, hasMore, error, goToPage, refresh } =
    usePaginatedAdminList({ loadPage, getId: (report: AdminReport) => report.id, resetKey: view });

  const denied = deniedReason("reviewsModerate");
  const productDenied = deniedReason("productsHide");

  async function act(action: ReportAction) {
    if (!token || !selected || running) return;
    setRunning(action);
    try {
      await resolveReport(token, selected.id, action);
      showToast({ title: DONE[action], tone: "success" });
      setSelected(null);
      void refresh();
    } catch (failure) {
      showToast({
        title: "That didn't work",
        description: failure instanceof Error ? failure.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setRunning(null);
    }
  }

  const columns = useMemo<Array<DirectoryColumn<AdminReport>>>(
    () => [
      {
        key: "target",
        header: "Reported",
        className: "min-w-[12rem] max-w-[18rem]",
        render: (report) => (
          <div className="min-w-0">
            <p className="font-medium text-textStrong">{TARGET_LABEL[report.target_type]}</p>
            <p className="truncate text-xs text-textMuted">{preview(report)}</p>
          </div>
        ),
      },
      {
        key: "reason",
        header: "Reason",
        className: "min-w-[9rem]",
        render: (report) => (
          <div>
            <p className="text-sm text-textStrong">{REASON_LABEL[report.reason] ?? report.reason}</p>
            {report.open_reports > 1 ? (
              <p className="text-xs text-textMuted">{report.open_reports} open reports about this</p>
            ) : null}
          </div>
        ),
      },
      {
        key: "about",
        header: "About",
        className: "min-w-[8rem] max-w-[12rem]",
        render: (report) => (
          <div className="min-w-0">
            <p className="truncate text-sm text-textStrong">{report.reported_user_name ?? "Unknown"}</p>
            {report.store_name ? <p className="truncate text-xs text-textMuted">{report.store_name}</p> : null}
          </div>
        ),
      },
      {
        key: "reporter",
        header: "Reported by",
        className: "min-w-[8rem] max-w-[11rem]",
        render: (report) => <p className="truncate text-sm text-textStrong">{report.reporter_name}</p>,
      },
      {
        key: "created",
        header: "When",
        className: "w-[9rem] whitespace-nowrap text-sm text-textMuted",
        render: (report) => formatDateTime(report.created_at),
      },
      // Every report on the first tab is open.
      ...(view === "closed"
        ? [
            {
              key: "status",
              header: "Status",
              className: "w-[8.5rem]",
              render: (report: AdminReport) => <StatePill {...STATUS[report.status]} />,
            },
          ]
        : []),
      {
        key: "actions",
        header: "Action",
        className: TABLE_ACTIONS_COLUMN_CLASS_WIDE,
        render: (report) => (
          <TableActionsCell>
            <TableActionBar>
              <TableActionBarItem label="Open report" onClick={() => setSelected(report)}>
                <Eye className="size-4 shrink-0" strokeWidth={2} />
              </TableActionBarItem>
            </TableActionBar>
          </TableActionsCell>
        ),
      },
    ],
    [view],
  );

  const hide = selected ? HIDE[selected.target_type] : undefined;
  const hideDenied = selected?.target_type === "product" ? productDenied : null;
  const canRestore =
    selected?.status === "hidden" &&
    (selected.target_type === "review" || selected.target_type === "service_review");

  return (
    <DirectoryPage
      eyebrow="Community"
      title="Reports"
      description="What shoppers and shops reported, newest first, as it read when they reported it."
      backRoute="/dashboard"
      onRefresh={() => void refresh()}
      refreshing={isLoading}
      tabs={
        <SegmentedTabs
          ariaLabel="Which reports"
          value={view}
          onChange={setView}
          tabs={[
            { value: "open", label: "Open" },
            { value: "closed", label: "Closed" },
          ]}
        />
      }
      cardTitle={view === "open" ? "Open reports" : "Closed reports"}
      count={items.length}
      columns={columns}
      data={items}
      keyExtractor={(report) => report.id}
      onRowClick={setSelected}
      isLoading={isLoading}
      error={error}
      onRetry={() => void refresh()}
      emptyTitle={view === "open" ? "No open reports" : "No closed reports"}
      emptyDescription={
        view === "open" ? "When someone reports a chat, review, store or product it shows up here." : undefined
      }
      pagination={{
        page,
        pageSize,
        onPageChange: goToPage,
        hasMore,
        isLoadingPage,
        loadedLabel: `per page, ${items.length} loaded`,
      }}
    >
      <Modal
        open={Boolean(selected)}
        onClose={() => (running ? undefined : setSelected(null))}
        title={selected ? `${TARGET_LABEL[selected.target_type]} reported` : "Report"}
        description={selected ? (REASON_LABEL[selected.reason] ?? selected.reason) : undefined}
        footer={
          selected?.status === "open" && !denied ? (
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="ghost" isLoading={running === "dismiss"} disabled={running !== null} onClick={() => void act("dismiss")} leftIcon={<X className="size-4" aria-hidden />}>
                Dismiss
              </Button>
              <Button variant="secondary" isLoading={running === "handled"} disabled={running !== null} onClick={() => void act("handled")} leftIcon={<Check className="size-4" aria-hidden />}>
                Mark as dealt with
              </Button>
              {hide && !hideDenied ? (
                <Button variant="danger" isLoading={running === "hide"} disabled={running !== null} onClick={() => void act("hide")} leftIcon={<EyeOff className="size-4" aria-hidden />}>
                  {hide.label}
                </Button>
              ) : null}
            </div>
          ) : canRestore && !denied ? (
            <div className="flex justify-end">
              <Button variant="secondary" isLoading={running === "restore"} disabled={running !== null} onClick={() => void act("restore")} leftIcon={<RotateCcw className="size-4" aria-hidden />}>
                Show review again
              </Button>
            </div>
          ) : undefined
        }
      >
        {selected ? (
          <DetailStack>
            <DetailSection title="As it was when reported">
              <Snapshot report={selected} />
            </DetailSection>

            {selected.note ? (
              <DetailSection title={`Note from ${selected.reporter_name}`}>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-textStrong">{selected.note}</p>
              </DetailSection>
            ) : null}

            <DetailSection title="Who">
              <DetailFields columns={2}>
                <DetailField label="Reported by" value={selected.reporter_name} />
                <DetailField label="About" value={selected.reported_user_name ?? "Unknown"} />
                <DetailField label="When" value={formatDateTime(selected.created_at)} />
                {selected.store_name ? <DetailField label="Store" value={selected.store_name} /> : null}
                {selected.resolved_at ? (
                  <DetailField
                    label={STATUS[selected.status].label}
                    value={`${selected.resolved_by_name ?? "An admin"}, ${formatDateTime(selected.resolved_at)}`}
                  />
                ) : null}
              </DetailFields>
              {/* Suspending already has a home, with its own checks and wording. */}
              <div className="mt-4 flex flex-wrap gap-3">
                {selected.reported_user_id && canAccessRoute("/users/full") ? (
                  <Button variant="secondary" onClick={() => navigate(`/users/full/${selected.reported_user_id}`)} leftIcon={<UserRound className="size-4" aria-hidden />}>
                    Open account
                  </Button>
                ) : null}
                {selected.store_id && canAccessRoute("/stores/full") ? (
                  <Button variant="secondary" onClick={() => navigate(`/stores/full/${selected.store_id}`)} leftIcon={<Store className="size-4" aria-hidden />}>
                    Open store
                  </Button>
                ) : null}
              </div>
            </DetailSection>

            {selected.status === "open" ? (
              <InlineAlert>
                {denied ??
                  (hide
                    ? (hideDenied ?? `${hide.label}: ${hide.effect}`)
                    : "There is nothing to hide here. If it is serious, suspend the account or the store, then mark this as dealt with.")}
              </InlineAlert>
            ) : null}
          </DetailStack>
        ) : null}
      </Modal>
    </DirectoryPage>
  );
}

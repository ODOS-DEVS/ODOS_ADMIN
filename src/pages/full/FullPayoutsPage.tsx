import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { getVendorWithdrawalRequests, updateVendorWithdrawalRequest } from "@/api/payoutsApi";
import { getFinanceOverview } from "@/api/financeApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useOpsQueueBadges } from "@/hooks/useOpsQueueBadges";
import { useToast } from "@/hooks/useToast";
import type { AdminFinanceOverview, AdminVendorWithdrawalRequest } from "@/types";
import { formatAgeLong, formatMoney, formatShortDateTime } from "@/utils/format";

const STEPS = [
  {
    title: "Vendor requests",
    detail: "From their available balance in the vendor app.",
  },
  { title: "You approve", detail: "Check the order history and payout account." },
  {
    title: "Send",
    detail: "Via Paystack transfer, or send by MoMo/bank yourself and record it.",
  },
  { title: "Vendor is notified", detail: "Balance drops; receipt in their app." },
];

/** Requests still waiting on an admin, as opposed to settled history. */
const OPEN_STATUSES = new Set(["pending", "approved", "processing"]);

export function FullPayoutsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { refresh: refreshBadges } = useOpsQueueBadges();
  const [requests, setRequests] = useState<AdminVendorWithdrawalRequest[]>([]);
  const [finance, setFinance] = useState<AdminFinanceOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    const [list, overview] = await Promise.allSettled([
      getVendorWithdrawalRequests(token),
      getFinanceOverview(token),
    ]);
    if (list.status === "fulfilled") setRequests(list.value);
    if (overview.status === "fulfilled") setFinance(overview.value);
    setIsLoading(false);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = useMemo(
    () =>
      requests
        .filter((request) => OPEN_STATUSES.has(request.status))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [requests],
  );
  const settled = useMemo(
    () =>
      requests
        .filter((request) => !OPEN_STATUSES.has(request.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 10),
    [requests],
  );

  const decide = async (
    request: AdminVendorWithdrawalRequest,
    status: AdminVendorWithdrawalRequest["status"],
  ) => {
    if (!token) return;
    setSavingId(request.id);
    try {
      await updateVendorWithdrawalRequest(token, request.id, { status });
      await load();
      void refreshBadges();
      showToast({
        title: status === "approved" ? "Payout approved" : "Payout rejected",
        description: `${request.vendorName} · ${formatMoney(request.amount)}`,
        tone: status === "approved" ? "success" : "info",
      });
    } catch (error) {
      showToast({
        title: "Could not update that request",
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Payouts"
        description="Vendors request a withdrawal from their balance. You approve it, then send it."
      />

      {/* Four steps, because the order of operations is the part people get
          wrong — approving is not sending, and the money does not move until
          someone sends it. */}
      <ol className="grid rounded-card border border-line bg-surface sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className={`flex gap-3 px-4 py-3.5 ${
              index > 0 ? "border-t border-line sm:border-t-0 xl:border-l" : ""
            } ${index === 1 ? "sm:border-l" : ""} ${index === 2 ? "sm:border-t xl:border-t-0" : ""} ${
              index === 3 ? "sm:border-l sm:border-t xl:border-t-0" : ""
            }`}
          >
            <span className="shrink-0 text-body tabular-nums text-textSubtle">{index + 1}</span>
            <span className="min-w-0">
              <span className="block text-body text-textStrong">{step.title}</span>
              <span className="block text-label text-textMuted">{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>

      <Panel
        title="Requests"
        meta={isLoading ? "Loading…" : `${open.length} open`}
      >
        {open.length === 0 ? (
          <EmptyState
            title="No payout requests"
            description={
              finance
                ? `Vendors haven't asked to withdraw yet. ${formatMoney(
                    finance.vendorLiabilityBalance,
                  )} is owed across the marketplace.`
                : "Vendors haven't asked to withdraw yet."
            }
          />
        ) : (
          open.map((request) => (
            <div
              key={request.id}
              className="flex flex-wrap items-center gap-4 border-b border-lineSoft px-4 py-3 last:border-b-0"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body text-textStrong">
                  {request.storeName || request.vendorName}
                </span>
                <span className="block truncate text-label text-textMuted">
                  {request.payoutMethodType} · {request.payoutAccountName}{" "}
                  {request.payoutAccountNumberMasked} · asked {formatAgeLong(request.createdAt)} ago
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-body tabular-nums text-textStrong">
                  {formatMoney(request.amount)}
                </span>
                <span className="block text-label text-textMuted">
                  of {formatMoney(request.walletAvailableBalance)} available
                </span>
              </span>
              <span className="w-28 shrink-0">
                <StatusBadge status={request.status} />
              </span>
              {request.status === "pending" ? (
                <span className="flex shrink-0 gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={savingId === request.id}
                    onClick={() => void decide(request, "rejected")}
                  >
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={savingId === request.id}
                    onClick={() => void decide(request, "approved")}
                  >
                    Approve
                  </Button>
                </span>
              ) : (
                <span className="w-[8.5rem] shrink-0 text-right text-label text-textMuted">
                  {request.status === "approved" ? "Waiting to be sent" : null}
                </span>
              )}
            </div>
          ))
        )}
      </Panel>

      <Panel
        title="Vendor balances"
        meta={
          finance
            ? `Owed ${formatMoney(finance.vendorLiabilityBalance)} · requested ${formatMoney(
                finance.pendingWithdrawalTotal,
              )}`
            : undefined
        }
      >
        {/* The frame lists every vendor with available, on-hold, last payout
            and payout account. There is no endpoint for it: /admin/payouts
            only serves withdrawal *requests*, so a vendor who has never asked
            to withdraw has no row anywhere in the API. The balances exist in
            VendorWallet; nothing exposes them. See design/API-GAPS.md #1.

            Showing the few vendors who happen to have an open request would
            read as the whole list and be wrong about everyone missing from
            it, so the panel says what it cannot show instead. */}
        <EmptyState
          title="Per-vendor balances aren’t available yet"
          description={
            <>
              The API serves withdrawal requests, not balances, so a vendor who
              has never requested one has no row to show. Marketplace totals are
              on{" "}
              <Link to="/finance" className="text-accent hover:underline">
                Finance
              </Link>
              .
            </>
          }
        />
      </Panel>

      {settled.length > 0 ? (
        <Panel title="Recently settled" meta={`${settled.length} shown`}>
          {settled.map((request) => (
            <div
              key={request.id}
              className="flex items-center gap-4 border-b border-lineSoft px-4 py-2.5 last:border-b-0"
            >
              <span className="w-32 shrink-0 text-label tabular-nums text-textMuted">
                {formatShortDateTime(request.paidAt ?? request.updatedAt)}
              </span>
              <span className="min-w-0 flex-1 truncate text-body text-textStrong">
                {request.storeName || request.vendorName}
              </span>
              <span className="w-28 shrink-0">
                <StatusBadge status={request.status} />
              </span>
              <span className="w-28 shrink-0 text-right text-body tabular-nums text-ink2">
                {formatMoney(request.amount)}
              </span>
            </div>
          ))}
        </Panel>
      ) : null}
    </div>
  );
}

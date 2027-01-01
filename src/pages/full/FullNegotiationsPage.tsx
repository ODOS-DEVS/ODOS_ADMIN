import { Ban, Handshake, ShieldOff, TrendingDown } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  cancelAgreement,
  getNegotiationDetail,
  getNegotiationStats,
  getNegotiationsPage,
  setProductNegotiable,
  setVendorNegotiable,
  type AdminNegotiation,
  type AdminNegotiationDetail,
  type NegotiationStats,
} from "@/api/negotiationsApi";
import { AdminFullHeader } from "@/components/admin/AdminShell";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { MetricStat } from "@/components/directory/MetricStat";
import { StatePill } from "@/components/directory/StatePill";
import { toneForStatus } from "@/components/directory/statusTone";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useInfiniteAdminList } from "@/hooks/useInfiniteAdminList";
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "open", label: "Open" },
  { value: "agreed", label: "Agreed" },
  { value: "completed", label: "Purchased" },
  { value: "rejected", label: "Declined" },
  { value: "expired", label: "Expired" },
];

const money = (value?: number | null) => (value == null ? "—" : `GHS ${value.toLocaleString()}`);

/**
 * Negotiation oversight.
 *
 * Built for the dispute case rather than for browsing: the search box takes a negotiation
 * reference, an agreement reference, an order number or part of a product name, because those
 * are what arrive in a complaint. The detail modal replays the whole exchange in order.
 *
 * The two moderation switches stop *new* haggling. They deliberately leave struck agreements
 * alone — the API enforces that too — because voiding a price a shopper was promised is a
 * refund decision, not a moderation one.
 */
export function FullNegotiationsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();

  const [query, setQuery] = useState("");
  /** What was typed, once typing stops, so each letter isn't its own request. */
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [stats, setStats] = useState<NegotiationStats | null>(null);
  const [detail, setDetail] = useState<AdminNegotiationDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirm, setConfirm] = useState<null | {
    title: string;
    body: string;
    run: () => Promise<void>;
  }>(null);

  // Search and status go to the server rather than filtering the loaded page: a dispute
  // reference is often on page nine, and the whole point is finding it by typing it.
  const loadPage = useCallback(
    (tokenValue: string, params: Parameters<typeof getNegotiationsPage>[1] = {}) =>
      getNegotiationsPage(tokenValue, {
        ...params,
        ...(search ? { search } : {}),
        ...(statusFilter !== "all" ? { status: statusFilter } : {}),
      }),
    [search, statusFilter],
  );

  const { items, isLoading, page, pageSize, isLoadingPage, hasMore, error, goToPage, refresh } =
    useInfiniteAdminList({
      loadPage,
      getId: (row: AdminNegotiation) => row.id,
      // Ask the server again when the search or status changes; without this the old rows stayed.
      resetKey: `${statusFilter}|${search}`,
    });

  useEffect(() => {
    if (!token) return;
    getNegotiationStats(token).then(setStats).catch(() => setStats(null));
  }, [token, items.length]);

  const openDetail = async (negotiationId: string) => {
    if (!token) return;
    setIsLoadingDetail(true);
    try {
      setDetail(await getNegotiationDetail(token, negotiationId));
    } catch (err) {
      showToast({
        title: "Couldn't load that negotiation",
        description: err instanceof Error ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const runAction = async (action: () => Promise<unknown>, success: string) => {
    if (!token) return;
    setActionLoading(true);
    try {
      await action();
      showToast({ title: success, tone: "success" });
      refresh();
      if (detail) setDetail(await getNegotiationDetail(token, detail.id));
    } catch (err) {
      showToast({
        title: "That didn't work",
        description: err instanceof Error ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setActionLoading(false);
      setConfirm(null);
    }
  };

  return (
    <div className="space-y-5">
      <AdminFullHeader
        eyebrow="Marketing"
        title="Negotiations"
        description="Every price negotiation on ODOS, with the full offer history behind each one."
        backRoute="/merchandising-campaigns/full"
        backLabel="Campaigns"
        onRefresh={refresh}
        refreshing={isLoading}
      />

      {stats ? (
        <div className="kpi-strip">
          <MetricStat
            label="Negotiations"
            value={stats.total.toLocaleString()}
            icon={Handshake}
            caption={`${stats.open} open, ${stats.completed} bought`}
            animationDelay={40}
          />
          <MetricStat
            label="Live agreements"
            value={stats.agreementsLive.toLocaleString()}
            icon={Handshake}
            tone="success"
            caption={`${stats.agreementsUsed} used, ${stats.agreementsExpired} expired`}
            animationDelay={80}
          />
          <MetricStat
            label="Negotiable products"
            value={stats.negotiableProducts.toLocaleString()}
            icon={TrendingDown}
            tone="info"
            caption="Accepting offers"
            animationDelay={120}
          />
          <MetricStat
            label="Deepest discount sold"
            value={stats.deepestDiscountPercent != null ? `${stats.deepestDiscountPercent}%` : "—"}
            icon={TrendingDown}
            tone={stats.deepestDiscountPercent != null && stats.deepestDiscountPercent >= 50 ? "warning" : "default"}
            caption={stats.deepestDiscountReference ?? "No completed purchases yet"}
            animationDelay={160}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Negotiation ref, agreement ref, order number or product"
          className="sm:w-80"
        />
        <FilterSelect
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          options={STATUS_OPTIONS}
        />
      </div>

      <DirectorySection
        cardTitle="Negotiations"
        count={items.length}
        data={items}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        error={error}
        onRetry={refresh}
        emptyTitle="No negotiations"
        emptyDescription="Nothing matches this search."
        columns={[
          {
            key: "product",
            header: "Product",
            render: (row) => (
              <div>
                <p className="font-medium">{row.productTitle}</p>
                <p className="mt-1 text-xs text-textMuted">{row.reference}</p>
              </div>
            ),
          },
          {
            key: "parties",
            header: "Buyer / Seller",
            render: (row) => (
              <div className="text-xs">
                <p>{row.customerName ?? "—"}</p>
                <p className="mt-1 text-textMuted">{row.vendorName ?? row.storeName ?? "—"}</p>
              </div>
            ),
          },
          {
            key: "price",
            header: "Listed, then latest",
            render: (row) => (
              <div className="text-xs">
                <p className="text-textMuted line-through">{money(row.listedUnitPrice)}</p>
                <p className="mt-1 font-medium">
                  {money(row.agreedUnitPrice ?? row.latestOfferPrice)}
                  {row.quantity ? ` × ${row.quantity}` : ""}
                </p>
              </div>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <div className="space-y-1">
                <StatePill tone={toneForStatus(row.status)} label={row.status} />
                {row.orderNumber ? (
                  <p className="text-xs text-textMuted">{row.orderNumber}</p>
                ) : null}
              </div>
            ),
          },
          {
            key: "updated",
            header: "Last activity",
            render: (row) => <span className="text-xs">{formatDate(row.updatedAt)}</span>,
          },
          {
            key: "actions",
            header: "",
            render: (row) => (
              <Button variant="secondary" onClick={() => openDetail(row.id)}>
                Inspect
              </Button>
            ),
          },
        ]}
        pagination={{
          page,
          pageSize,
          onPageChange: goToPage,
          hasMore,
          isLoadingPage,
          loadedLabel: `per page, ${items.length} loaded`,
        }}
      />

      <Modal
        open={Boolean(detail) || isLoadingDetail}
        onClose={() => setDetail(null)}
        title={detail ? `Negotiation ${detail.reference}` : "Loading…"}
      >
        {detail ? (
          <div className="space-y-5">
            <div className="rounded-card border border-line p-4">
              <p className="font-medium">{detail.productTitle}</p>
              <p className="mt-1 text-xs text-textMuted">
                {detail.customerName ?? "Buyer"} to {detail.vendorName ?? detail.storeName ?? "Seller"}
              </p>
              <p className="mt-2 text-xs text-textMuted">
                Listed {money(detail.listedUnitPrice)} at the time
                {detail.currentListedPrice != null &&
                detail.currentListedPrice !== detail.listedUnitPrice
                  ? `, now ${money(detail.currentListedPrice)}`
                  : ""}
                {detail.selectedColor || detail.selectedSize
                  ? `, ${[detail.selectedColor, detail.selectedSize].filter(Boolean).join(" / ")}`
                  : ""}
              </p>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Offer history</h3>
              <ol className="space-y-2">
                {detail.offers.map((offer) => (
                  <li
                    key={offer.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-medium capitalize">{offer.actorRole}</span>
                      <span className="ml-2">
                        {money(offer.unitPrice)} × {offer.quantity}
                      </span>
                      {offer.message ? (
                        <span className="mt-0.5 block truncate text-xs text-textMuted">
                          “{offer.message}”
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-right">
                      <StatePill tone={toneForStatus(offer.status)} label={offer.status} />
                      <span className="mt-1 block text-xs text-textMuted">
                        {formatDate(offer.createdAt)}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {detail.agreement ? (
              <div className="rounded-card border border-line p-4">
                <h3 className="text-sm font-semibold">Agreement {detail.agreement.reference}</h3>
                <p className="mt-1 text-sm">
                  {money(detail.agreement.agreedUnitPrice)} × {detail.agreement.quantity}, down from{" "}
                  {money(detail.agreement.listedUnitPrice)}
                </p>
                <p className="mt-1 text-xs text-textMuted">
                  {detail.agreement.status}
                  {detail.agreement.orderNumber ? `, order ${detail.agreement.orderNumber}` : ""} ·
                  expires {formatDate(detail.agreement.expiresAt)}
                </p>
                {detail.agreement.status === "accepted" ? (
                  <Button
                    variant="danger"
                    className="mt-3"
                    disabled={actionLoading}
                    onClick={() =>
                      setConfirm({
                        title: "Void this agreed price?",
                        body:
                          "The buyer will no longer be able to check out at this price. Use this " +
                          "for a dispute outcome, not for routine moderation.",
                        run: () =>
                          runAction(
                            () => cancelAgreement(token!, detail.agreement!.id, "Admin dispute action"),
                            "Agreement voided",
                          ),
                      })
                    }
                  >
                    <Ban size={14} />
                    Void agreement
                  </Button>
                ) : null}
              </div>
            ) : null}

            <div className="rounded-card border border-line p-4">
              <h3 className="text-sm font-semibold">Moderation</h3>
              <p className="mt-1 text-xs text-textMuted">
                Stops new offers. Agreements already struck stay valid until they expire or are
                voided above.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={actionLoading}
                  onClick={() =>
                    setConfirm({
                      title: detail.productIsNegotiable
                        ? "Stop offers on this product?"
                        : "Allow offers on this product?",
                      body: detail.productIsNegotiable
                        ? "Shoppers will no longer be able to make offers on it."
                        : "Shoppers will be able to make offers on it again.",
                      run: () =>
                        runAction(
                          () =>
                            setProductNegotiable(
                              token!,
                              detail.productId,
                              !detail.productIsNegotiable,
                              "Admin action from negotiation oversight",
                            ),
                          detail.productIsNegotiable ? "Offers stopped" : "Offers allowed",
                        ),
                    })
                  }
                >
                  <TrendingDown size={14} />
                  {detail.productIsNegotiable ? "Stop offers on product" : "Allow offers on product"}
                </Button>
                <Button
                  variant="danger"
                  disabled={actionLoading}
                  onClick={() =>
                    setConfirm({
                      title: "Stop offers across this whole vendor?",
                      body:
                        "Every product this vendor owns stops accepting offers. Their existing " +
                        "agreements are untouched.",
                      run: () =>
                        runAction(
                          () =>
                            setVendorNegotiable(
                              token!,
                              detail.vendorUserId,
                              false,
                              "Admin action from negotiation oversight",
                            ),
                          "Offers stopped for this vendor",
                        ),
                    })
                  }
                >
                  <ShieldOff size={14} />
                  Stop offers for vendor
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-textMuted">
            <Handshake size={16} className="mx-auto mb-2" />
            Loading negotiation…
          </p>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title ?? ""}
        description={confirm?.body ?? ""}
        confirmLabel="Confirm"
        confirmVariant="danger"
        isLoading={actionLoading}
        onClose={() => setConfirm(null)}
        onConfirm={() => void confirm?.run()}
      />
    </div>
  );
}

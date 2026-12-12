import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { Views } from "@/components/ui/Views";
import { getProductsPage, updateProductStatus } from "@/api/productsApi";
import { getVendorApplicationsPage } from "@/api/vendorApplicationsApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useOpsQueueBadges } from "@/hooks/useOpsQueueBadges";
import { useToast } from "@/hooks/useToast";
import type { Product, VendorApplication } from "@/types";
import { formatAge, formatAgeLong, formatMoney } from "@/utils/format";
import {
  buildProductChecks,
  decisionHint,
  median,
  type CheckVerdict,
} from "@/utils/reviewChecks";

/**
 * One queue for everything waiting on a decision.
 *
 * The redesign's first stakeholder decision: "Approve the combined Review
 * queue — replaces Vendor applications, Product review, Support, Payouts and
 * Refunds as separate first-level pages." Those pages still exist and are
 * still routed; what changes is that the work in them is counted and opened
 * from one place, oldest first, with the decision buttons on screen.
 *
 * The products tab is the full review experience because it is where the
 * backlog is (56 of 58 items at the time the frames were drawn). The other
 * tabs count their queue honestly and hand off to the page that owns it.
 */

const TABS = [
  { id: "products", label: "Products", to: "/review-queue" },
  { id: "vendor-applications", label: "Vendor applications", to: "/review-queue/vendor-applications" },
  { id: "support", label: "Support", to: "/review-queue/support" },
  { id: "payouts", label: "Payouts", to: "/review-queue/payouts" },
  { id: "refunds", label: "Refunds", to: "/review-queue/refunds" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const VERDICT_MARK: Record<CheckVerdict, { glyph: string; className: string }> = {
  pass: { glyph: "✓", className: "text-success" },
  warn: { glyph: "!", className: "text-warning" },
  manual: { glyph: "○", className: "text-textSubtle" },
};

function ProductReview({
  product,
  categoryMedian,
  onDecision,
  isSaving,
}: {
  product: Product;
  categoryMedian: number | null;
  onDecision: (decision: "approve" | "reject") => void;
  isSaving: boolean;
}) {
  const checks = useMemo(
    () => buildProductChecks(product, categoryMedian),
    [product, categoryMedian],
  );
  const hint = decisionHint(checks);

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex items-start gap-3 border-b border-line px-6 py-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-section font-semibold text-textStrong">{product.name}</h2>
          <p className="mt-0.5 text-body text-textMuted">
            {product.storeName ?? "No store"} · submitted {formatAgeLong(product.createdAt)} ago
          </p>
        </div>
        {product.storeSlug ? (
          <a
            href={`https://odos.market/store/${product.storeSlug}`}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 text-body text-textMuted transition hover:text-textStrong"
          >
            Open in store <span aria-hidden>↗</span>
          </a>
        ) : null}
      </div>

      <div className="flex-1 space-y-5 px-6 py-5">
        <div className="flex gap-2">
          {product.images.length === 0 ? (
            <p className="text-body text-textMuted">No photos uploaded.</p>
          ) : (
            product.images.slice(0, 3).map((image) => (
              <img
                key={image}
                src={image}
                alt=""
                className="size-[108px] rounded-control border border-line object-cover"
              />
            ))
          )}
        </div>

        <dl className="grid grid-cols-2 rounded-card border border-line sm:grid-cols-4">
          {[
            {
              term: "Price",
              value: formatMoney(product.price),
              note:
                categoryMedian === null
                  ? "No category median yet"
                  : `Category median ${formatMoney(categoryMedian)}`,
            },
            {
              term: "Stock",
              value: `${product.stock} unit${product.stock === 1 ? "" : "s"}`,
              note: product.stock <= 5 ? "At or below low-stock threshold" : undefined,
            },
            {
              term: "Variants",
              value:
                [...(product.colorOptions ?? []), ...(product.sizeOptions ?? [])].length > 0
                  ? `${(product.colorOptions ?? []).length} colour · ${(product.sizeOptions ?? []).length} size`
                  : "None",
            },
            { term: "Category", value: product.category || "Uncategorised", note: product.subcategory ?? undefined },
          ].map((fact, index) => (
            <div
              key={fact.term}
              className={`px-3.5 py-3 ${index > 0 ? "border-l border-line" : ""}`}
            >
              <dt className="text-label text-textMuted">{fact.term}</dt>
              <dd className="mt-1 text-section text-textStrong">{fact.value}</dd>
              {fact.note ? <p className="mt-1 text-micro text-textSubtle">{fact.note}</p> : null}
            </div>
          ))}
        </dl>

        <div>
          <p className="text-label text-textMuted">Description</p>
          <p className="mt-1 whitespace-pre-line text-body text-ink2">
            {product.description || "No description."}
          </p>
        </div>

        <ul className="rounded-card border border-line">
          {checks.map((check) => {
            const mark = VERDICT_MARK[check.verdict];
            return (
              <li
                key={check.id}
                className="flex items-center gap-3 border-b border-lineSoft px-3.5 py-2.5 last:border-b-0"
              >
                <span aria-hidden className={`w-3.5 shrink-0 text-body ${mark.className}`}>
                  {mark.glyph}
                </span>
                <span className="min-w-0 flex-1 text-body text-ink2">{check.label}</span>
                {check.note ? (
                  <span
                    className={`shrink-0 text-body ${
                      check.verdict === "warn" ? "text-warning-text" : "text-textMuted"
                    }`}
                  >
                    {check.note}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-line bg-surface px-6 py-3">
        <p className="min-w-0 flex-1 text-body text-textMuted">{hint ?? ""}</p>
        <Button variant="danger" onClick={() => onDecision("reject")} disabled={isSaving}>
          Reject
        </Button>
        {/* The frames offer a third decision between approve and reject. The
            API has no state for it — ProductStatus is pending | active |
            hidden | suspended, with no reason field — so rather than mapping
            it onto `hidden` and losing the vendor's instruction, the button
            says why it cannot be used yet. */}
        <Button
          disabled
          title="Needs a changes-requested product state and a reason field on the API"
        >
          Request changes
        </Button>
        <Button variant="primary" onClick={() => onDecision("approve")} isLoading={isSaving}>
          Approve
        </Button>
      </div>
    </div>
  );
}

function ProductsQueue() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { refresh: refreshBadges } = useOpsQueueBadges();
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const page = await getProductsPage(token, { status: "pending", limit: 50 });
      setProducts(page.items);
      setTotal(page.items.length + (page.has_more ? 1 : 0));
      setSelectedId((current) =>
        current && page.items.some((item) => item.id === current)
          ? current
          : (page.items[0]?.id ?? null),
      );
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = products.find((product) => product.id === selectedId) ?? null;

  // The median is taken across the pending set in the same category. It is a
  // comparison between like listings rather than a catalogue-wide average,
  // and it is null — and said to be null — when there is nothing to compare.
  const categoryMedian = useMemo(() => {
    if (!selected) return null;
    const peers = products
      .filter((product) => product.id !== selected.id && product.category === selected.category)
      .map((product) => product.price);
    return median(peers);
  }, [products, selected]);

  const decide = useCallback(
    async (product: Product, decision: "approve" | "reject") => {
      if (!token) return;
      setSavingId(product.id);
      try {
        await updateProductStatus(token, product.id, decision === "approve" ? "active" : "suspended");
        showToast({
          title: decision === "approve" ? "Product approved" : "Product rejected",
          description: product.name,
          tone: decision === "approve" ? "success" : "info",
        });
        // Advance to the next item rather than returning to the top, so a
        // queue can be worked through without re-finding your place.
        const index = products.findIndex((item) => item.id === product.id);
        const next = products[index + 1] ?? products[index - 1] ?? null;
        setProducts((current) => current.filter((item) => item.id !== product.id));
        setTotal((current) => Math.max(0, current - 1));
        setSelectedId(next?.id ?? null);
        void refreshBadges();
      } catch (error) {
        showToast({
          title: "Could not save that decision",
          description: error instanceof Error ? error.message : "Try again.",
          tone: "error",
        });
      } finally {
        setSavingId(null);
      }
    },
    [token, products, showToast, refreshBadges],
  );

  // J / K move through the queue, A and X decide — the shortcuts the frames
  // print on the buttons and in the list footer.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const index = products.findIndex((product) => product.id === selectedId);
      const key = event.key.toLowerCase();
      if (key === "j" && index < products.length - 1) {
        event.preventDefault();
        setSelectedId(products[index + 1].id);
      } else if (key === "k" && index > 0) {
        event.preventDefault();
        setSelectedId(products[index - 1].id);
      } else if ((key === "a" || key === "x") && selected && !savingId) {
        event.preventDefault();
        void decide(selected, key === "a" ? "approve" : "reject");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [products, selectedId, selected, savingId, decide]);

  if (isLoading && products.length === 0) {
    return (
      <Panel>
        <div className="px-4 py-10 text-center text-body text-textMuted">Loading the queue…</div>
      </Panel>
    );
  }

  if (products.length === 0) {
    return (
      <Panel>
        <EmptyState
          title="Nothing waiting for review"
          description="Every submitted product has been approved or rejected. New submissions land here as vendors make them."
          action={
            <Button onClick={() => void load()}>Check again</Button>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
      <Panel
        className="self-start"
        bodyClassName="max-h-[calc(100vh-15rem)] overflow-y-auto"
        title="Oldest first"
        meta={`${products.length} of ${total}`}
      >
        <ul>
          {products.map((product) => {
            const isSelected = product.id === selectedId;
            return (
              <li key={product.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(product.id)}
                  aria-current={isSelected ? "true" : undefined}
                  className={`flex w-full items-center gap-3 border-b border-lineSoft px-4 py-3 text-left transition last:border-b-0 ${
                    isSelected ? "bg-surfaceMuted" : "hover:bg-surfaceMuted"
                  }`}
                >
                  {product.images[0] ? (
                    <img
                      src={product.images[0]}
                      alt=""
                      className="size-10 shrink-0 rounded-control border border-line object-cover"
                    />
                  ) : (
                    <span className="size-10 shrink-0 rounded-control border border-line bg-canvas" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-textStrong">{product.name}</span>
                    <span className="block truncate text-label text-textMuted">
                      {product.storeName ?? "No store"} · {formatMoney(product.price)}
                    </span>
                  </span>
                  <span className="shrink-0 text-label text-textSubtle">
                    {formatAge(product.createdAt)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="border-t border-line px-4 py-2 text-label text-textSubtle">
          <kbd className="font-sans">J</kbd> <kbd className="font-sans">K</kbd> to move ·{" "}
          <kbd className="font-sans">A</kbd> approve · <kbd className="font-sans">X</kbd> reject
        </p>
      </Panel>

      <Panel bodyClassName="min-h-[32rem]">
        {selected ? (
          <ProductReview
            product={selected}
            categoryMedian={categoryMedian}
            isSaving={savingId === selected.id}
            onDecision={(decision) => void decide(selected, decision)}
          />
        ) : (
          <EmptyState title="Nothing selected" description="Pick a product from the list." />
        )}
      </Panel>
    </div>
  );
}

function VendorApplicationsQueue() {
  const { token } = useAdminAuth();
  const [applications, setApplications] = useState<VendorApplication[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void (async () => {
      try {
        const page = await getVendorApplicationsPage(token, { status: "pending", limit: 50 });
        if (!cancelled) setApplications(page.items);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (isLoading) {
    return (
      <Panel>
        <div className="px-4 py-10 text-center text-body text-textMuted">Loading applications…</div>
      </Panel>
    );
  }

  if (applications.length === 0) {
    return (
      <Panel>
        <EmptyState
          title="No applications waiting"
          description="Vendors who apply to sell on ODOS appear here for approval."
        />
      </Panel>
    );
  }

  return (
    <Panel title="Oldest first" meta={`${applications.length} waiting`}>
      <ul>
        {applications.map((application) => (
          <li key={application.id} className="border-b border-lineSoft last:border-b-0">
            <Link
              to={`/review-queue/vendor-applications/${application.id}`}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-surfaceMuted"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body text-textStrong">
                  {application.businessName}
                </span>
                <span className="block truncate text-label text-textMuted">
                  {application.businessCategory} · {application.city}, {application.region}
                </span>
              </span>
              <span className="shrink-0 text-label text-textSubtle">
                {formatAgeLong(application.createdAt)}
              </span>
              <span aria-hidden className="shrink-0 text-textSubtle">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** A queue the review panel counts but hands off to the page that owns it. */
function HandoffQueue({
  count,
  title,
  description,
  to,
  linkLabel,
}: {
  count: number;
  title: string;
  description: string;
  to: string;
  linkLabel: string;
}) {
  return (
    <Panel>
      <EmptyState
        title={count === 0 ? title : `${count} waiting`}
        description={description}
        action={
          <Link
            to={to}
            className="inline-flex h-8 items-center rounded-control border border-line bg-surface px-3 text-body font-medium text-textStrong transition hover:bg-surfaceMuted"
          >
            {linkLabel} <span aria-hidden className="ml-1">→</span>
          </Link>
        }
      />
    </Panel>
  );
}

export function ReviewQueuePage() {
  const { tab } = useParams<{ tab: string }>();
  const navigate = useNavigate();
  const { badges } = useOpsQueueBadges();
  const { canAccess } = useAdminPermissions();

  const activeTab: TabId = TABS.some((entry) => entry.id === tab)
    ? (tab as TabId)
    : "products";

  const counts: Record<TabId, number> = {
    products: badges.pendingProducts,
    "vendor-applications": badges.pendingVendorApplications,
    support: badges.supportWaitingOnAdmin,
    payouts: badges.pendingWithdrawals,
    refunds: badges.openReturnRequests,
  };

  const featureFor: Record<TabId, string> = {
    products: "products",
    "vendor-applications": "vendors",
    support: "support",
    payouts: "payouts",
    refunds: "returns",
  };

  const visibleTabs = TABS.filter((entry) => canAccess(featureFor[entry.id]));
  const total = visibleTabs.reduce((sum, entry) => sum + counts[entry.id], 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-h1 font-semibold text-textStrong">Review queue</h1>
        <p className="mt-1 text-body text-textMuted">
          {total === 0
            ? "Nothing is waiting on a decision."
            : `${total} ${total === 1 ? "thing is" : "things are"} waiting on a decision, oldest first.`}
        </p>
      </div>

      <Views
        views={visibleTabs.map((entry) => ({
          id: entry.id,
          label: entry.label,
          count: counts[entry.id],
        }))}
        activeId={activeTab}
        onChange={(id) => {
          const target = TABS.find((entry) => entry.id === id);
          if (target) navigate(target.to);
        }}
      />

      {activeTab === "products" ? <ProductsQueue /> : null}
      {activeTab === "vendor-applications" ? <VendorApplicationsQueue /> : null}
      {activeTab === "support" ? (
        <HandoffQueue
          count={counts.support}
          title="No threads waiting"
          description="Support threads with no admin reply are counted here and answered in the inbox."
          to="/inbox"
          linkLabel="Open the inbox"
        />
      ) : null}
      {activeTab === "payouts" ? (
        <HandoffQueue
          count={counts.payouts}
          title="No payout requests"
          description="Vendors request a withdrawal from their balance; approving and sending happens on Payouts."
          to="/payouts"
          linkLabel="Open payouts"
        />
      ) : null}
      {activeTab === "refunds" ? (
        <HandoffQueue
          count={counts.refunds}
          title="No open refunds"
          description="Return and refund requests are counted here and resolved on the refunds page."
          to="/refunds"
          linkLabel="Open refunds"
        />
      ) : null}
    </div>
  );
}

import { CheckCircle2, Edit3, Inbox, Package, Plus, Radio, Trash2, XCircle, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  createFlashSaleEvent,
  deleteFlashSaleEvent,
  getFlashSaleEventsPage,
  updateFlashSaleEvent,
} from "@/api/flashSaleEventsApi";
import {
  getFlashSaleNominationsPage,
  reviewFlashSaleNomination,
  type FlashSaleNomination,
} from "@/api/flashSaleNominationsApi";
import { getProducts } from "@/api/productsApi";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { MetricStat } from "@/components/directory/MetricStat";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill } from "@/components/directory/StatePill";
import { labelForStatus, toneForStatus } from "@/components/directory/statusTone";
import { RejectRequestDialog } from "@/components/promotions/RejectRequestDialog";
import { Button } from "@/components/ui/Button";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Modal } from "@/components/ui/Modal";
import { AdminFullHeader } from "@/components/admin/AdminShell";
import { SearchInput } from "@/components/ui/SearchInput";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useInfiniteAdminList } from "@/hooks/useInfiniteAdminList";
import { useToast } from "@/hooks/useToast";
import type { FlashSaleEvent, Product } from "@/types";
import { formatDate } from "@/utils/format";

type PageView = "events" | "nominations";

type FlashSaleEventFormValues = {
  slug: string;
  title: string;
  subtitle: string;
  sortOrder: number;
  status: FlashSaleEvent["status"];
  startsAt: string;
  endsAt: string;
  productIds: string[];
};

const initialForm: FlashSaleEventFormValues = {
  slug: "",
  title: "",
  subtitle: "",
  sortOrder: 1,
  status: "active",
  startsAt: "",
  endsAt: "",
  productIds: [],
};

function toDateTimeLocal(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

function toIsoString(value: string) {
  if (!value.trim()) return null;
  return new Date(value).toISOString();
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function eventWindowLabel(event: FlashSaleEvent) {
  const start = event.startsAt ? formatDate(event.startsAt) : "Live now";
  return `${start} – ${formatDate(event.endsAt)}`;
}

export function FullFlashSaleEventsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  // In the address, so the dashboard can link straight to what needs approving.
  const view: PageView = searchParams.get("view") === "nominations" ? "nominations" : "events";
  const setView = useCallback(
    (next: PageView) => setSearchParams(next === "events" ? {} : { view: next }, { replace: true }),
    [setSearchParams],
  );
  const {
    items: events,
    isLoading,
    page,
    pageSize,
    isLoadingPage,
    hasMore,
    error,
    goToPage,
    refresh,
    replaceItem,
    removeItem,
    setItems,
  } = useInfiniteAdminList({
    loadPage: getFlashSaleEventsPage,
    // Loaded on both tabs: approving a request means choosing one of these.
    getId: (event) => event.id,
  });
  const [nominationStatusFilter, setNominationStatusFilter] = useState("pending");
  const {
    items: nominations,
    isLoading: isLoadingNominations,
    page: nominationsPage,
    pageSize: nominationsPageSize,
    isLoadingPage: isLoadingNominationsPage,
    hasMore: nominationsHasMore,
    error: nominationsError,
    goToPage: goToNominationsPage,
    refresh: refreshNominations,
    replaceItem: replaceNomination,
  } = useInfiniteAdminList({
    // Filtered by the server: filtering one loaded page hid older requests.
    loadPage: (authToken, params) =>
      getFlashSaleNominationsPage(authToken, { ...params, status: nominationStatusFilter }),
    getId: (nomination) => nomination.id,
    enabled: view === "nominations",
    resetKey: nominationStatusFilter,
  });
  const [pendingNominationCount, setPendingNominationCount] = useState(0);
  const [approvingNomination, setApprovingNomination] = useState<FlashSaleNomination | null>(null);
  const [rejectingNomination, setRejectingNomination] = useState<FlashSaleNomination | null>(null);
  const [approveEventId, setApproveEventId] = useState("");
  const [approvePrice, setApprovePrice] = useState("");
  const [approveOldPrice, setApproveOldPrice] = useState("");
  const [approveStockLimit, setApproveStockLimit] = useState("");
  const [nominationActionLoading, setNominationActionLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [productQuery, setProductQuery] = useState("");
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<FlashSaleEvent | null>(null);
  const [eventForm, setEventForm] = useState<FlashSaleEventFormValues>(initialForm);
  const [deleteTarget, setDeleteTarget] = useState<FlashSaleEvent | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadProducts = useCallback(async () => {
    if (!token) return;
    try {
      const nextProducts = await getProducts(token);
      setProducts(nextProducts.filter((item) => item.status === "active"));
    } catch {
      // picker data is optional; list errors surface via useInfiniteAdminList
    }
  }, [token]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const matchesQuery =
        !query.trim() ||
        event.title.toLowerCase().includes(query.toLowerCase()) ||
        event.slug.toLowerCase().includes(query.toLowerCase());
      const matchesStatus = statusFilter === "all" || event.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [events, query, statusFilter]);

  const filteredNominations = useMemo(() => {
    if (nominationStatusFilter === "all") return nominations;
    return nominations.filter((nomination) => nomination.status === nominationStatusFilter);
  }, [nominationStatusFilter, nominations]);

  // Its own request, so the number is right before the tab is ever opened.
  const loadPendingNominationCount = useCallback(async () => {
    if (!token) return;
    try {
      const pending = await getFlashSaleNominationsPage(token, { status: "pending", limit: 100 });
      setPendingNominationCount(pending.items.length);
    } catch {
      // The list itself reports errors; a missing count is not worth a second one.
    }
  }, [token]);

  useEffect(() => {
    void loadPendingNominationCount();
  }, [loadPendingNominationCount]);

  function openApproveModal(nomination: FlashSaleNomination) {
    setApprovingNomination(nomination);
    setApproveEventId(nomination.eventId ?? "");
    setApprovePrice(nomination.proposedPrice != null ? String(nomination.proposedPrice) : "");
    setApproveOldPrice(
      nomination.proposedOldPrice != null ? String(nomination.proposedOldPrice) : "",
    );
    setApproveStockLimit(nomination.stockLimit != null ? String(nomination.stockLimit) : "");
  }

  async function handleApproveNomination() {
    if (!token || !approvingNomination) return;
    if (!approveEventId.trim()) {
      showToast({
        title: "Choose an event",
        description: "An approved nomination needs a flash sale event to belong to.",
        tone: "error",
      });
      return;
    }
    if (!approvePrice.trim()) {
      showToast({
        title: "Flash price required",
        description: "Set the flash sale price before approving.",
        tone: "error",
      });
      return;
    }

    setNominationActionLoading(true);
    try {
      const updated = await reviewFlashSaleNomination(token, approvingNomination.id, {
        status: "approved",
        eventId: approveEventId,
        flashSalePrice: Number(approvePrice),
        flashSaleOldPrice: approveOldPrice.trim() ? Number(approveOldPrice) : null,
        stockLimit: approveStockLimit.trim() ? Number(approveStockLimit) : null,
      });
      replaceNomination(updated);
      void loadPendingNominationCount();
      showToast({
        title: "Flash sale approved",
        description: `${updated.productTitle ?? "Product"} is now live in the flash sale.`,
        tone: "success",
      });
      setApprovingNomination(null);
    } catch (approveError) {
      showToast({
        title: "Unable to approve nomination",
        description: approveError instanceof Error ? approveError.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setNominationActionLoading(false);
    }
  }

  async function handleRejectNomination(nomination: FlashSaleNomination, reviewNotes: string) {
    if (!token) return;
    replaceNomination(
      await reviewFlashSaleNomination(token, nomination.id, { status: "rejected", reviewNotes }),
    );
    void loadPendingNominationCount();
    showToast({
      title: "Request rejected",
      description: `${nomination.productTitle ?? "The product"} was not selected for this flash sale.`,
      tone: "success",
    });
  }

  const filteredProducts = useMemo(() => {
    const normalized = productQuery.trim().toLowerCase();
    if (!normalized) return products.slice(0, 40);
    return products
      .filter(
        (product) =>
          product.name.toLowerCase().includes(normalized) ||
          product.id.toLowerCase().includes(normalized) ||
          product.category.toLowerCase().includes(normalized),
      )
      .slice(0, 40);
  }, [productQuery, products]);

  function resetEditorState() {
    setEventForm(initialForm);
    setEditingEvent(null);
    setProductQuery("");
  }

  function openCreateModal() {
    resetEditorState();
    setIsEditorOpen(true);
  }

  function openEditModal(event: FlashSaleEvent) {
    setEditingEvent(event);
    setEventForm({
      slug: event.slug,
      title: event.title,
      subtitle: event.subtitle ?? "",
      sortOrder: event.sortOrder,
      status: event.status,
      startsAt: toDateTimeLocal(event.startsAt),
      endsAt: toDateTimeLocal(event.endsAt),
      productIds: event.productIds,
    });
    setProductQuery("");
    setIsEditorOpen(true);
  }

  function toggleProductSelection(productId: string) {
    setEventForm((current) => ({
      ...current,
      productIds: current.productIds.includes(productId)
        ? current.productIds.filter((id) => id !== productId)
        : [...current.productIds, productId],
    }));
  }

  async function handleSave() {
    if (!token) return;
    if (!eventForm.title.trim() || !eventForm.endsAt.trim()) {
      showToast({
        title: "Missing details",
        description: "Add a title and end time before saving.",
        tone: "error",
      });
      return;
    }

    const slug = slugify(eventForm.slug || eventForm.title);
    if (!slug) {
      showToast({
        title: "Slug required",
        description: "Add a valid event slug before saving.",
        tone: "error",
      });
      return;
    }

    setActionLoading(true);
    try {
      const payload = {
        slug,
        title: eventForm.title.trim(),
        subtitle: eventForm.subtitle.trim() || null,
        sortOrder: eventForm.sortOrder,
        status: eventForm.status,
        startsAt: toIsoString(eventForm.startsAt),
        endsAt: toIsoString(eventForm.endsAt) ?? new Date().toISOString(),
        productIds: eventForm.productIds,
      };

      if (editingEvent) {
        const updated = await updateFlashSaleEvent(token, editingEvent.id, payload);
        replaceItem(updated);
        showToast({
          title: "Flash sale event updated",
          description: `${updated.title} is live in the mobile app.`,
          tone: "success",
        });
      } else {
        const created = await createFlashSaleEvent(token, payload);
        setItems((current) => [created, ...current]);
        showToast({
          title: "Flash sale event created",
          description: `${created.title} is ready for the mobile app.`,
          tone: "success",
        });
      }

      setIsEditorOpen(false);
      resetEditorState();
    } catch (saveError) {
      showToast({
        title: "Unable to save event",
        description: saveError instanceof Error ? saveError.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleArchive() {
    if (!token || !deleteTarget) return;
    setActionLoading(true);
    try {
      await deleteFlashSaleEvent(token, deleteTarget.id);
      replaceItem({ ...deleteTarget, status: "disabled" });
      showToast({
        title: "Flash sale event archived",
        description: `${deleteTarget.title} has been hidden from the app.`,
        tone: "success",
      });
      setDeleteTarget(null);
    } catch (archiveError) {
      showToast({
        title: "Unable to archive event",
        description: archiveError instanceof Error ? archiveError.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <AdminFullHeader
        eyebrow="Flash sale events"
        title="Flash sale events"
        description="Every flash event, product roster, and schedule."
        backRoute="/flash-sale-events"
        onRefresh={() => {
          void loadPendingNominationCount();
          void (view === "events" ? refresh() : refreshNominations());
        }}
        refreshing={view === "events" ? isLoading : isLoadingNominations}
        actions={
          view === "events" ? (
            <Button leftIcon={<Plus className="size-4" />} onClick={openCreateModal}>
              Create event
            </Button>
          ) : undefined
        }
      />

      <div className="kpi-strip">
        <MetricStat label="Events" value={events.length.toLocaleString()} icon={Zap} caption="Loaded on this page" animationDelay={40} />
        <MetricStat label="Live now" value={events.filter((event) => event.status === "active").length.toLocaleString()} icon={Radio} tone="success" caption="Running in the app" animationDelay={80} />
        <MetricStat label="Featured products" value={events.reduce((total, event) => total + event.productIds.length, 0).toLocaleString()} icon={Package} tone="info" caption="Across every event" animationDelay={120} />
        <MetricStat label="Waiting for approval" value={pendingNominationCount.toLocaleString()} icon={Inbox} tone="warning" caption="Vendor requests to approve" animationDelay={160} />
      </div>

      <div className="flex">
        <SegmentedTabs
          ariaLabel="Switch between events and vendor nominations"
          tabs={[
            { value: "events", label: "Events", count: events.length },
            { value: "nominations", label: "Requests to approve", count: pendingNominationCount },
          ]}
          value={view}
          onChange={(value) => setView(value as PageView)}
        />
      </div>

      {view === "events" && pendingNominationCount > 0 ? (
        <InlineAlert>
          <span className="flex flex-wrap items-center justify-between gap-3">
            {pendingNominationCount === 1
              ? "1 vendor request is waiting for your approval."
              : `${pendingNominationCount} vendor requests are waiting for your approval.`}
            <Button variant="secondary" onClick={() => setView("nominations")}>
              Review requests
            </Button>
          </span>
        </InlineAlert>
      ) : null}

      {view === "nominations" ? (
        <DirectorySection
          cardTitle="Vendor flash sale requests"
          count={filteredNominations.length}
          listSummary="Approve to publish the vendor's flash price into an event, or reject with a note."
          cardAction={<FilterSelect
                value={nominationStatusFilter}
                onChange={(event) => setNominationStatusFilter(event.target.value)}
                options={[
                  { label: "Pending", value: "pending" },
                  { label: "Approved", value: "approved" },
                  { label: "Rejected", value: "rejected" },
                  { label: "All", value: "all" },
                ]}
              />}
          columns={[
              {
                key: "product",
                header: "Product",
                render: (nomination) => (
                  <div>
                    <p className="font-medium">{nomination.productTitle ?? nomination.productId}</p>
                    <p className="mt-1 text-xs text-textMuted">
                      {nomination.vendorName ?? nomination.vendorUserId}
                    </p>
                    {nomination.eventTitle ? (
                      <p className="mt-1 text-xs text-textMuted">Event: {nomination.eventTitle}</p>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "pricing",
                header: "Proposed pricing",
                render: (nomination) => (
                  <div className="text-sm">
                    {nomination.proposedPrice != null ? (
                      <p className="font-medium">GHS {nomination.proposedPrice.toFixed(2)}</p>
                    ) : (
                      <p className="text-textMuted">Not set</p>
                    )}
                    {nomination.proposedOldPrice != null ? (
                      <p className="text-xs text-textMuted">
                        was GHS {nomination.proposedOldPrice.toFixed(2)}
                      </p>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "stock",
                header: "Stock cap",
                render: (nomination) =>
                  nomination.stockLimit != null ? (
                    <div className="text-sm">
                      <p className="font-medium">
                        {nomination.unitsSold ?? 0} / {nomination.stockLimit} sold
                      </p>
                      {nomination.unitsRemaining != null ? (
                        <p className="text-xs text-textMuted">
                          {nomination.unitsRemaining} left
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-textMuted">Unlimited</span>
                  ),
              },
              {
                key: "status",
                header: "Status",
                render: (nomination) => <StatePill label={labelForStatus(nomination.status)} tone={toneForStatus(nomination.status)} />,
              },
              {
                key: "actions",
                header: "Actions",
                render: (nomination) =>
                  nomination.status === "pending" ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        leftIcon={<CheckCircle2 className="size-4" />}
                        onClick={() => openApproveModal(nomination)}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        leftIcon={<XCircle className="size-4" />}
                        onClick={() => setRejectingNomination(nomination)}
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-textMuted">
                      {nomination.reviewNotes || "Reviewed"}
                    </span>
                  ),
              },]}
          data={filteredNominations}
          keyExtractor={(nomination) => nomination.id}
          isLoading={isLoadingNominations}
          error={nominationsError}
          onRetry={() => void refreshNominations()}
          emptyTitle="Nothing here"
          emptyDescription="Vendor flash-price submissions appear here."
          pagination={{
            page: nominationsPage,
            pageSize: nominationsPageSize,
            onPageChange: goToNominationsPage,
            hasMore: nominationsHasMore,
            isLoadingPage: isLoadingNominationsPage,
            loadedLabel: `per page, ${nominations.length} loaded`,
          }}
        />
      ) : null}

      {view === "events" ? (
      <DirectorySection
        cardTitle="Flash sale calendar"
        count={filteredEvents.length}
        listSummary="Each event runs to its end time, then drops out of the app automatically."
        cardAction={<div className="flex flex-col gap-3 sm:flex-row">
            <SearchInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search events"
              className="sm:w-80"
            />
            <FilterSelect
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={[
                { label: "All statuses", value: "all" },
                { label: "Active", value: "active" },
                { label: "Disabled", value: "disabled" },
              ]}
            />
          </div>}
        columns={[
              {
                key: "event",
                header: "Event",
                render: (event) => (
                  <div>
                    <p className="font-medium">{event.title}</p>
                    <p className="mt-1 text-xs text-textMuted">{event.slug}</p>
                    {event.subtitle ? (
                      <p className="mt-1 text-xs text-textMuted">{event.subtitle}</p>
                    ) : null}
                  </div>
                ),
              },
              {
                key: "window",
                header: "Window",
                render: (event) => eventWindowLabel(event),
              },
              {
                key: "products",
                header: "Products",
                render: (event) =>
                  `${event.productIds.length} item${event.productIds.length === 1 ? "" : "s"}`,
              },
              {
                key: "order",
                header: "Order",
                render: (event) => event.sortOrder,
              },
              {
                key: "status",
                header: "Status",
                render: (event) => <StatePill label={labelForStatus(event.status)} tone={toneForStatus(event.status)} />,
              },
              {
                key: "actions",
                header: "Actions",
                render: (event) => (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      leftIcon={<Edit3 className="size-4" />}
                      onClick={() => openEditModal(event)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      leftIcon={<Trash2 className="size-4" />}
                      onClick={() => setDeleteTarget(event)}
                    >
                      Archive
                    </Button>
                  </div>
                ),
              },]}
        data={filteredEvents}
        keyExtractor={(event) => event.id}
        isLoading={isLoading}
        error={error}
        onRetry={() => void refresh()}
        emptyTitle="No flash sale events"
        emptyDescription="Create an event or adjust the filters."
        pagination={{
          page,
          pageSize,
          onPageChange: goToPage,
          hasMore,
          isLoadingPage,
          loadedLabel: `per page, ${events.length} loaded`,
        }}
      />
      ) : null}

      <Modal
        open={Boolean(approvingNomination)}
        title="Approve flash sale nomination"
        description={
          approvingNomination
            ? `${approvingNomination.productTitle ?? "This product"} will go live at the flash price below.`
            : undefined
        }
        onClose={() => setApprovingNomination(null)}
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setApprovingNomination(null)}>
              Cancel
            </Button>
            <Button
              isLoading={nominationActionLoading}
              onClick={() => void handleApproveNomination()}
            >
              Approve
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block space-y-2">
            <span className="text-sm text-textMuted">Flash sale event</span>
            <select
              className="app-select"
              value={approveEventId}
              onChange={(event) => setApproveEventId(event.target.value)}
            >
              <option value="">Select an event</option>
              {events.map((eventOption) => (
                <option key={eventOption.id} value={eventOption.id}>
                  {eventOption.title}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm text-textMuted">Flash price (GHS)</span>
              <input
                type="number"
                min={0}
                className="app-input"
                value={approvePrice}
                onChange={(event) => setApprovePrice(event.target.value)}
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm text-textMuted">Was price (GHS, optional)</span>
              <input
                type="number"
                min={0}
                className="app-input"
                value={approveOldPrice}
                onChange={(event) => setApproveOldPrice(event.target.value)}
              />
            </label>
          </div>

          <label className="block space-y-2">
            <span className="text-sm text-textMuted">Stock cap (optional)</span>
            <input
              type="number"
              min={0}
              placeholder="Leave blank for unlimited"
              className="app-input"
              value={approveStockLimit}
              onChange={(event) => setApproveStockLimit(event.target.value)}
            />
            <span className="text-xs text-textMuted">
              Once this many units sell at the flash price, the item automatically reverts to its
              regular price.
            </span>
          </label>
        </div>
      </Modal>

      <Modal
        open={isEditorOpen}
        title={editingEvent ? "Edit flash sale event" : "Create flash sale event"}
        description="Event timing and products are served to the mobile app through the catalog API."
        onClose={() => {
          setIsEditorOpen(false);
          resetEditorState();
        }}
        size="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              onClick={() => {
                setIsEditorOpen(false);
                resetEditorState();
              }}
            >
              Cancel
            </Button>
            <Button isLoading={actionLoading} onClick={() => void handleSave()}>
              {editingEvent ? "Save changes" : "Create event"}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block space-y-2">
            <span className="text-sm text-textMuted">Title</span>
            <input
              className="app-input"
              value={eventForm.title}
              onChange={(event) =>
                setEventForm((current) => ({
                  ...current,
                  title: event.target.value,
                  slug: current.slug || slugify(event.target.value),
                }))
              }
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm text-textMuted">Slug</span>
            <input
              className="app-input"
              value={eventForm.slug}
              onChange={(event) =>
                setEventForm((current) => ({ ...current, slug: slugify(event.target.value) }))
              }
            />
          </label>

          <label className="block space-y-2">
            <span className="text-sm text-textMuted">Subtitle</span>
            <input
              className="app-input"
              value={eventForm.subtitle}
              onChange={(event) =>
                setEventForm((current) => ({ ...current, subtitle: event.target.value }))
              }
            />
          </label>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm text-textMuted">Starts at</span>
              <input
                type="datetime-local"
                className="app-input"
                value={eventForm.startsAt}
                onChange={(event) =>
                  setEventForm((current) => ({ ...current, startsAt: event.target.value }))
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm text-textMuted">Ends at</span>
              <input
                type="datetime-local"
                className="app-input"
                value={eventForm.endsAt}
                onChange={(event) =>
                  setEventForm((current) => ({ ...current, endsAt: event.target.value }))
                }
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm text-textMuted">Sort order</span>
              <input
                type="number"
                min={0}
                className="app-input"
                value={eventForm.sortOrder}
                onChange={(event) =>
                  setEventForm((current) => ({
                    ...current,
                    sortOrder: Number(event.target.value) || 0,
                  }))
                }
              />
            </label>
            <label className="block space-y-2">
              <span className="text-sm text-textMuted">Status</span>
              <select
                className="app-select"
                value={eventForm.status}
                onChange={(event) =>
                  setEventForm((current) => ({
                    ...current,
                    status: event.target.value as FlashSaleEvent["status"],
                  }))
                }
              >
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
          </div>

          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-textMuted">Products</p>
                <p className="text-xs text-textMuted">
                  {eventForm.productIds.length} selected for this event
                </p>
              </div>
              <SearchInput
                value={productQuery}
                onChange={(event) => setProductQuery(event.target.value)}
                placeholder="Search products"
                className="sm:w-72"
              />
            </div>
            <div className="max-h-64 space-y-2 overflow-y-auto rounded-card border border-line p-3">
              {filteredProducts.length === 0 ? (
                <p className="text-sm text-textMuted">No active products match this search.</p>
              ) : (
                filteredProducts.map((product) => (
                  <label
                    key={product.id}
                    className="flex cursor-pointer items-start gap-3 rounded-control px-2 py-2 hover:bg-surfaceMuted"
                  >
                    <input
                      type="checkbox"
                      checked={eventForm.productIds.includes(product.id)}
                      onChange={() => toggleProductSelection(product.id)}
                    />
                    <span>
                      <span className="block font-medium text-textStrong">{product.name}</span>
                      <span className="block text-xs text-textMuted">
                        {product.id}, {product.category}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Archive flash sale event?"
        description="This event will stop appearing in the mobile app."
        confirmLabel="Archive"
        confirmVariant="danger"
        isLoading={actionLoading}
        onConfirm={() => void handleArchive()}
        onClose={() => setDeleteTarget(null)}
      />

      <RejectRequestDialog
        open={Boolean(rejectingNomination)}
        name={rejectingNomination?.productTitle ?? "this request"}
        effect="It won't be part of the flash sale."
        initialReason={rejectingNomination?.reviewNotes}
        onClose={() => setRejectingNomination(null)}
        onReject={async (reason) => {
          if (rejectingNomination) await handleRejectNomination(rejectingNomination, reason);
        }}
      />
    </div>
  );
}

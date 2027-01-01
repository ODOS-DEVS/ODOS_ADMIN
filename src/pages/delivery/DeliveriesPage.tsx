import { X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { getDeliveriesPage, getDeliveryZones, type DeliveryListFilters } from "@/api/deliveryAdminApi";
import { AssignRiderDialog, type AssignTarget } from "@/components/delivery/AssignRiderDialog";
import { buildDeliveryColumns } from "@/components/delivery/deliveryColumns";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePaginatedAdminList } from "@/hooks/usePaginatedAdminList";
import { usePolling } from "@/hooks/usePolling";
import { useToast } from "@/hooks/useToast";
import { useDeliveryOutlet } from "@/pages/delivery/DeliveryLayout";
import type { DeliveryFleet, DeliveryListItem, DeliveryStatusGroup, DeliveryZone } from "@/types/delivery";
import type { AdminListParams } from "@/types/pagination";
import { DELIVERY_GROUP_TABS } from "@/utils/deliveryLabels";

const PAGE_SIZE = 25;
const GROUPS = DELIVERY_GROUP_TABS.map((tab) => tab.value);

export function DeliveriesPage() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { can } = useAdminPermissions();
  const canAssign = can("delivery.assign");
  const { overview, refreshOverview } = useDeliveryOutlet();
  const [params, setParams] = useSearchParams();
  const fromId = useId();
  const toId = useId();

  const statusParam = params.get("status") ?? "all";
  const status = (GROUPS as string[]).includes(statusParam) ? (statusParam as DeliveryStatusGroup | "all") : "all";
  const fleet = (params.get("fleet") ?? "all") as DeliveryFleet | "all";
  const zoneId = params.get("zone_id") ?? "";
  const vendorId = params.get("vendor_id") ?? "";
  const courierId = params.get("courier_id") ?? "";
  const dateFrom = params.get("date_from") ?? "";
  const dateTo = params.get("date_to") ?? "";
  const q = params.get("q") ?? "";

  const [search, setSearch] = useState(q);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);

  const setParam = useCallback(
    (key: string, value: string) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (!value || value === "all") next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // The search box writes to the URL once typing pauses.
  useEffect(() => {
    if (search.trim() === q) return;
    const timer = window.setTimeout(() => setParam("q", search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q, search, setParam]);

  useEffect(() => {
    if (!token) return;
    getDeliveryZones(token)
      .then(setZones)
      .catch(() => setZones([]));
  }, [token]);

  const filters = useMemo<DeliveryListFilters>(
    () => ({
      status,
      fleet,
      zoneId: zoneId || undefined,
      vendorId: vendorId || undefined,
      courierId: courierId || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      q: q || undefined,
    }),
    [courierId, dateFrom, dateTo, fleet, q, status, vendorId, zoneId],
  );

  const loadPage = useCallback(
    async (authToken: string, page: AdminListParams) => {
      const result = await getDeliveriesPage(authToken, filters, {
        limit: page.limit ?? PAGE_SIZE,
        offset: page.offset ?? 0,
      });
      if ((page.offset ?? 0) === 0) setTotal(result.total);
      return result;
    },
    [filters],
  );

  const list = usePaginatedAdminList<DeliveryListItem>({
    loadPage,
    getId: (row) => row.id,
    pageSize: PAGE_SIZE,
    enabled: Boolean(token),
    resetKey: JSON.stringify(filters),
  });

  // Live work: keep what's on screen current without a manual refresh.
  usePolling(() => void list.refresh(), 30_000, !list.isLoading);

  const columns = useMemo(
    () =>
      buildDeliveryColumns({
        onOpen: (row) => navigate(`/delivery/deliveries/${row.id}`),
        onOpenOrder: (row) => navigate(`/orders/full/${row.orderId}`),
        onAssign: (row) =>
          setAssignTarget({
            deliveryId: row.id,
            orderNumber: row.orderNumber,
            fleet: row.fleet,
            store: row.store,
            currentRiderId: row.rider?.courierId ?? null,
            tripKind: row.tripKind,
          }),
        canAssign,
        omit: courierId ? ["rider"] : vendorId ? ["store"] : [],
      }),
    [canAssign, courierId, navigate, vendorId],
  );

  const scopeStoreName = vendorId ? list.items.find((row) => row.store?.id === vendorId)?.store?.name : undefined;
  const scopeRiderName = courierId
    ? list.items.find((row) => row.rider?.courierId === courierId)?.rider?.fullName
    : undefined;
  const hasFilters = Boolean(fleet !== "all" || zoneId || vendorId || courierId || dateFrom || dateTo || q);

  const clearFilters = () => {
    setSearch("");
    setParams(status === "all" ? {} : { status }, { replace: true });
  };

  const tabs = DELIVERY_GROUP_TABS.map((tab) => ({
    ...tab,
    count: tab.value === "awaiting" && overview ? overview.awaitingRider : undefined,
  }));

  const emptyCopy: Record<string, { title: string; description: string }> = {
    awaiting: { title: "Nothing is waiting for a rider", description: "Every delivery has been claimed or assigned." },
    active: { title: "No deliveries on the road", description: "When riders pick up orders they appear here." },
    problem: { title: "No delivery problems", description: "Failed deliveries, returns and disputes show up here." },
    delivered: { title: "No deliveries completed", description: "Try a wider date range." },
    cancelled: { title: "No cancelled deliveries", description: "Try a wider date range." },
    all: { title: "No deliveries yet", description: "Deliveries appear when stores mark orders ready for a rider." },
  };
  const empty = hasFilters
    ? { title: "No deliveries match these filters", description: "Clear the filters or try a different search." }
    : emptyCopy[status];

  return (
    <>
      <DirectorySection
        cardTitle="Deliveries"
        count={total ?? list.items.length}
        listSummary={
          scopeRiderName || courierId
            ? `Showing deliveries for ${scopeRiderName ?? "one rider"}.`
            : scopeStoreName || vendorId
              ? `Showing deliveries from ${scopeStoreName ?? "one store"}.`
              : "Updates every 30 seconds. Open a delivery to see its timeline, offers and rider pay."
        }
        cardAction={
          <Button
            variant="secondary"
            onClick={() => {
              void list.refresh();
              void refreshOverview();
            }}
            isLoading={list.isLoadingPage && !list.isLoading}
          >
            Refresh
          </Button>
        }
        tabs={
          <SegmentedTabs
            tabs={tabs}
            value={status}
            onChange={(value) => setParam("status", value)}
            ariaLabel="Delivery status"
          />
        }
        search={
          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Order number, rider or store"
            aria-label="Search deliveries"
          />
        }
        filters={
          <>
            <FilterSelect
              aria-label="Carried by"
              value={fleet}
              onChange={(event) => setParam("fleet", event.target.value)}
              options={[
                { label: "Any rider", value: "all" },
                { label: "ODOS riders", value: "odos" },
                { label: "Store riders", value: "vendor" },
              ]}
            />
            <FilterSelect
              aria-label="Pay zone"
              value={zoneId || "all"}
              onChange={(event) => setParam("zone_id", event.target.value)}
              options={[
                { label: "Any zone", value: "all" },
                ...zones.map((zone) => ({ label: zone.isActive ? zone.name : `${zone.name} (off)`, value: zone.id })),
              ]}
            />
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={fromId} className="text-[13px] text-textMuted">
                From
              </label>
              <input
                id={fromId}
                type="date"
                className="app-input w-auto"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(event) => setParam("date_from", event.target.value)}
              />
              <label htmlFor={toId} className="text-[13px] text-textMuted">
                to
              </label>
              <input
                id={toId}
                type="date"
                className="app-input w-auto"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(event) => setParam("date_to", event.target.value)}
              />
            </div>
            {vendorId ? (
              <ScopeChip
                label={`Store: ${scopeStoreName ?? "selected store"}`}
                onClear={() => setParam("vendor_id", "")}
              />
            ) : null}
            {courierId ? (
              <ScopeChip
                label={`Rider: ${scopeRiderName ?? "selected rider"}`}
                onClear={() => setParam("courier_id", "")}
              />
            ) : null}
            {hasFilters ? (
              <Button variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </>
        }
        columns={columns}
        data={list.items}
        keyExtractor={(row) => row.id}
        onRowClick={(row) => navigate(`/delivery/deliveries/${row.id}`)}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refresh()}
        emptyTitle={empty.title}
        emptyDescription={empty.description}
        pagination={{
          page: list.page,
          pageSize: PAGE_SIZE,
          onPageChange: list.goToPage,
          hasMore: list.hasMore,
          isLoadingPage: list.isLoadingPage,
          loadedLabel: `${list.items.length} loaded`,
        }}
      />

      <AssignRiderDialog
        target={assignTarget}
        onClose={() => setAssignTarget(null)}
        onAssigned={(name) => {
          setAssignTarget(null);
          showToast({ title: "Rider assigned", description: `${name} has been told about the delivery.`, tone: "success" });
          void list.refresh();
          void refreshOverview();
        }}
      />
    </>
  );
}

function ScopeChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex min-h-9 items-center gap-1 rounded-control border border-line bg-surfaceMuted pl-3 text-[13px] text-ink max-sm:min-h-11">
      {label}
      <button
        type="button"
        onClick={onClear}
        aria-label={`Remove filter: ${label}`}
        className="grid size-8 place-items-center rounded-control text-textMuted hover:bg-navHover hover:text-ink max-sm:size-10"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </span>
  );
}

export default DeliveriesPage;

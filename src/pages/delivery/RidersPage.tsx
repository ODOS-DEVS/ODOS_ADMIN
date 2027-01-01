import clsx from "clsx";
import { ListChecks, PauseCircle, PlayCircle, Star, UserRound } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router-dom";

import { getRiderApplicationsPage, getRidersPage, type RiderListFilters } from "@/api/deliveryAdminApi";
import { OnlineState } from "@/components/delivery/DeliveryUi";
import { RiderStatusDialogs, type RiderStatusTarget } from "@/components/delivery/RiderStatusDialogs";
import { DirectorySection } from "@/components/directory/DirectorySection";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { RowMenu, type RowMenuItem } from "@/components/ui/RowMenu";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePaginatedAdminList } from "@/hooks/usePaginatedAdminList";
import { useDeliveryOutlet } from "@/pages/delivery/DeliveryLayout";
import type {
  DeliveryFleet,
  RiderApplicationListItem,
  RiderApplicationStatus,
  RiderListItem,
  RiderStatus,
} from "@/types/delivery";
import type { AdminListParams } from "@/types/pagination";
import { APPLICATION_STATUS_META, formatAgo, vehicleLabel } from "@/utils/deliveryLabels";
import { formatDate, formatDateTime } from "@/utils/format";

const PAGE_SIZE = 25;

/** Typing pauses before the search reaches the API. */
function useDebounced(value: string, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value.trim()), delay);
    return () => window.clearTimeout(timer);
  }, [delay, value]);
  return debounced;
}

function RiderTabs({ pending }: { pending: number }) {
  const tabs = [
    { to: "/delivery/riders", label: "Roster", end: true },
    { to: "/delivery/riders/applications", label: "Applications", end: false, count: pending },
  ];
  return (
    <nav aria-label="Riders" className="relative no-scrollbar flex gap-5 overflow-x-auto shadow-[inset_0_-1px_0_theme(colors.lineSoft)]">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            clsx(
              "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[13.5px] font-medium transition-colors max-sm:h-11",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30",
              isActive ? "border-ink text-ink" : "border-transparent text-textMuted hover:text-ink",
            )
          }
        >
          {tab.label}
          {tab.count ? (
            <span className="rounded-chip bg-accentSoft px-1.5 text-[12px] tabular-nums leading-5 text-ink">
              {tab.count > 99 ? "99+" : tab.count}
              <span className="sr-only"> waiting for review</span>
            </span>
          ) : null}
        </NavLink>
      ))}
    </nav>
  );
}

/* ---------- Roster ---------- */

function RosterSection() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { can } = useAdminPermissions();
  const canManage = can("delivery.manage_personnel");
  const { overview, refreshOverview } = useDeliveryOutlet();
  const [params, setParams] = useSearchParams();
  const vendorId = params.get("vendor_id") ?? "";
  const [fleet, setFleet] = useState<DeliveryFleet | "all">(() => (params.get("fleet") as DeliveryFleet) ?? "all");
  const [status, setStatus] = useState<RiderStatus | "all">("all");
  const [online, setOnline] = useState<"all" | "true" | "false">("all");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [total, setTotal] = useState<number | null>(null);
  const [statusTarget, setStatusTarget] = useState<RiderStatusTarget | null>(null);

  const filters = useMemo<RiderListFilters>(
    () => ({ fleet, status, online, vendorId: vendorId || undefined, q: q || undefined }),
    [fleet, online, q, status, vendorId],
  );

  const loadPage = useCallback(
    async (authToken: string, page: AdminListParams) => {
      const result = await getRidersPage(authToken, filters, { limit: page.limit ?? PAGE_SIZE, offset: page.offset ?? 0 });
      if ((page.offset ?? 0) === 0) setTotal(result.total);
      return result;
    },
    [filters],
  );

  const list = usePaginatedAdminList<RiderListItem>({
    loadPage,
    getId: (row) => row.courierId,
    pageSize: PAGE_SIZE,
    enabled: Boolean(token),
    resetKey: JSON.stringify(filters),
  });

  const columns = useMemo<Array<DirectoryColumn<RiderListItem>>>(
    () => [
      {
        key: "rider",
        header: "Rider",
        className: "min-w-[11rem]",
        render: (row) => (
          <div className="min-w-0">
            <Link to={`/delivery/riders/${row.courierId}`} className="truncate font-medium text-ink underline-offset-2 hover:underline">
              {row.fullName}
            </Link>
            <p className="truncate text-xs text-textMuted">{row.phoneNumber ?? "No phone"}</p>
          </div>
        ),
      },
      {
        key: "state",
        header: "Now",
        className: "min-w-[8rem]",
        render: (row) => (
          <div>
            <OnlineState isOnline={row.isOnline} suspended={row.status === "suspended"} />
            {row.activeDeliveryId ? (
              <Link
                to={`/delivery/deliveries/${row.activeDeliveryId}`}
                className="mt-0.5 block text-xs text-ink2 underline-offset-2 hover:underline"
              >
                On a delivery
              </Link>
            ) : null}
          </div>
        ),
      },
      {
        key: "fleet",
        header: "Rides for",
        className: "min-w-[8rem] max-w-[12rem]",
        render: (row) =>
          row.vendor ? (
            <span className="block truncate text-ink">{row.vendor.name}</span>
          ) : (
            <span className="text-ink">ODOS</span>
          ),
      },
      {
        key: "vehicle",
        header: "Vehicle",
        className: "min-w-[8rem]",
        render: (row) => (
          <div className="min-w-0">
            <p className="text-ink">{vehicleLabel(row.vehicleType)}</p>
            {row.plateNumber ? <p className="truncate text-xs text-textMuted">{row.plateNumber}</p> : null}
          </div>
        ),
      },
      {
        key: "deliveries",
        header: "Deliveries",
        className: "w-[6.5rem] text-right [&]:text-right",
        render: (row) => <span className="tabular-nums">{row.totalDeliveries.toLocaleString()}</span>,
      },
      {
        key: "rating",
        header: "Rating",
        className: "w-[5.5rem]",
        render: (row) =>
          row.rating !== null ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star className="size-3.5 fill-ink2 text-ink2" aria-hidden />
              {row.rating.toFixed(1)}
            </span>
          ) : (
            <span className="text-textMuted">No ratings</span>
          ),
      },
      {
        key: "seen",
        header: "Last seen",
        className: "w-[8rem] whitespace-nowrap",
        render: (row) => (row.isOnline ? <span className="text-ink">Now</span> : formatAgo(row.locationUpdatedAt)),
      },
      {
        key: "actions",
        header: "Actions",
        className: "w-[3.5rem] text-right",
        render: (row) => {
          const items: RowMenuItem[] = [
            { key: "open", label: "Open profile", icon: <UserRound />, onSelect: () => navigate(`/delivery/riders/${row.courierId}`) },
            {
              key: "deliveries",
              label: "See their deliveries",
              icon: <ListChecks />,
              onSelect: () => navigate(`/delivery/deliveries?courier_id=${encodeURIComponent(row.courierId)}`),
            },
          ];
          if (canManage) {
            items.push(
              row.status === "suspended"
                ? {
                    key: "reinstate",
                    label: "Reinstate",
                    icon: <PlayCircle />,
                    onSelect: () => setStatusTarget({ courierId: row.courierId, fullName: row.fullName, action: "reinstate" }),
                  }
                : {
                    key: "suspend",
                    label: "Suspend",
                    icon: <PauseCircle />,
                    tone: "danger",
                    onSelect: () =>
                      setStatusTarget({
                        courierId: row.courierId,
                        fullName: row.fullName,
                        action: "suspend",
                        activeDeliveryId: row.activeDeliveryId,
                      }),
                  },
            );
          }
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${row.fullName}`} />
            </div>
          );
        },
      },
    ],
    [canManage, navigate],
  );

  const hasFilters = fleet !== "all" || status !== "all" || online !== "all" || Boolean(q) || Boolean(vendorId);
  const onlineNow = overview ? overview.ridersOnline.odos + overview.ridersOnline.vendor : null;
  const vendorName = vendorId ? list.items.find((row) => row.vendor?.id === vendorId)?.vendor?.name : undefined;

  return (
    <>
      <DirectorySection
        cardTitle="Riders"
        count={total ?? list.items.length}
        listSummary={
          vendorId
            ? `Riders who belong to ${vendorName ?? "one store"}.`
            : onlineNow !== null
              ? `${onlineNow} online now: ${overview?.ridersOnline.odos ?? 0} ODOS, ${overview?.ridersOnline.vendor ?? 0} store riders.`
              : undefined
        }
        cardAction={
          <Button variant="secondary" onClick={() => void list.refresh()} isLoading={list.isLoadingPage && !list.isLoading}>
            Refresh
          </Button>
        }
        tabs={<RiderTabs pending={overview?.pendingApplications ?? 0} />}
        search={
          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, phone or plate"
            aria-label="Search riders"
          />
        }
        filters={
          <>
            <FilterSelect
              aria-label="Rides for"
              value={fleet}
              onChange={(event) => setFleet(event.target.value as DeliveryFleet | "all")}
              options={[
                { label: "ODOS and store riders", value: "all" },
                { label: "ODOS riders", value: "odos" },
                { label: "Store riders", value: "vendor" },
              ]}
            />
            <FilterSelect
              aria-label="Account"
              value={status}
              onChange={(event) => setStatus(event.target.value as RiderStatus | "all")}
              options={[
                { label: "Active and suspended", value: "all" },
                { label: "Active", value: "active" },
                { label: "Suspended", value: "suspended" },
              ]}
            />
            <FilterSelect
              aria-label="Online"
              value={online}
              onChange={(event) => setOnline(event.target.value as "all" | "true" | "false")}
              options={[
                { label: "Online or offline", value: "all" },
                { label: "Online now", value: "true" },
                { label: "Offline", value: "false" },
              ]}
            />
            {hasFilters ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setFleet("all");
                  setStatus("all");
                  setOnline("all");
                  setSearch("");
                  if (vendorId) setParams({}, { replace: true });
                }}
              >
                Clear filters
              </Button>
            ) : null}
          </>
        }
        columns={columns}
        data={list.items}
        keyExtractor={(row) => row.courierId}
        onRowClick={(row) => navigate(`/delivery/riders/${row.courierId}`)}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refresh()}
        emptyTitle={hasFilters ? "No riders match these filters" : "No riders yet"}
        emptyDescription={
          hasFilters
            ? "Clear the filters or try a different search."
            : "Riders appear here once their application is approved, or when a store invites its own riders."
        }
        pagination={{
          page: list.page,
          pageSize: PAGE_SIZE,
          onPageChange: list.goToPage,
          hasMore: list.hasMore,
          isLoadingPage: list.isLoadingPage,
          loadedLabel: `${list.items.length} loaded`,
        }}
      />
      <RiderStatusDialogs
        target={statusTarget}
        onClose={() => setStatusTarget(null)}
        onDone={() => {
          setStatusTarget(null);
          void list.refresh();
          void refreshOverview();
        }}
      />
    </>
  );
}

/* ---------- Applications ---------- */

const APPLICATION_TABS: Array<{ value: RiderApplicationStatus; label: string }> = [
  { value: "pending", label: "Waiting for review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

function ApplicationsSection() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { overview } = useDeliveryOutlet();
  const [status, setStatus] = useState<RiderApplicationStatus>("pending");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [total, setTotal] = useState<number | null>(null);

  const loadPage = useCallback(
    async (authToken: string, page: AdminListParams) => {
      const result = await getRiderApplicationsPage(
        authToken,
        { status, q: q || undefined },
        { limit: page.limit ?? PAGE_SIZE, offset: page.offset ?? 0 },
      );
      if ((page.offset ?? 0) === 0) setTotal(result.total);
      return result;
    },
    [q, status],
  );

  const list = usePaginatedAdminList<RiderApplicationListItem>({
    loadPage,
    getId: (row) => row.id,
    pageSize: PAGE_SIZE,
    enabled: Boolean(token),
    resetKey: `${status}|${q}`,
  });

  const columns = useMemo<Array<DirectoryColumn<RiderApplicationListItem>>>(
    () => [
      {
        key: "applicant",
        header: "Applicant",
        className: "min-w-[11rem]",
        render: (row) => (
          <div className="min-w-0">
            <Link
              to={`/delivery/applications/${row.id}`}
              className="truncate font-medium text-ink underline-offset-2 hover:underline"
            >
              {row.fullName}
            </Link>
            <p className="truncate text-xs text-textMuted">{row.phoneNumber ?? "No phone"}</p>
          </div>
        ),
      },
      {
        key: "joining",
        header: "Joining",
        className: "min-w-[9rem] max-w-[13rem]",
        render: (row) =>
          row.vendor ? (
            <span className="block truncate text-ink">Invited by {row.vendor.name}</span>
          ) : (
            <span className="text-ink">ODOS riders</span>
          ),
      },
      {
        key: "vehicle",
        header: "Vehicle",
        className: "w-[8rem]",
        render: (row) => vehicleLabel(row.vehicleType),
      },
      {
        key: "area",
        header: "Area",
        className: "min-w-[9rem]",
        render: (row) => [row.city, row.region].filter(Boolean).join(", ") || "—",
      },
      {
        key: "submitted",
        header: "Submitted",
        className: "w-[10rem] whitespace-nowrap",
        render: (row) =>
          row.submittedAt ? (
            <span title={formatDateTime(row.submittedAt)}>{formatDate(row.submittedAt)}</span>
          ) : (
            "—"
          ),
      },
      {
        key: "status",
        header: "Status",
        className: "w-[10rem]",
        render: (row) => (
          <StatePill label={APPLICATION_STATUS_META[row.status].label} tone={APPLICATION_STATUS_META[row.status].tone} />
        ),
      },
    ],
    [],
  );

  const tabs = APPLICATION_TABS.map((tab) => ({
    ...tab,
    count: tab.value === "pending" ? overview?.pendingApplications : undefined,
  }));

  const emptyCopy: Record<RiderApplicationStatus, { title: string; description: string }> = {
    pending: {
      title: "No applications waiting",
      description: "New rider sign-ups from the ODOS Rider app land here for review.",
    },
    approved: { title: "No approved applications", description: "Approved riders also appear on the roster." },
    rejected: { title: "No rejected applications", description: "Rejected applicants can fix their details and apply again." },
  };

  return (
    <DirectorySection
      cardTitle="Rider applications"
      count={total ?? list.items.length}
      listSummary="Store-invited riders are approved automatically and only show here once decided."
      cardAction={
        <Button variant="secondary" onClick={() => void list.refresh()} isLoading={list.isLoadingPage && !list.isLoading}>
          Refresh
        </Button>
      }
      tabs={
        <div>
          <RiderTabs pending={overview?.pendingApplications ?? 0} />
          <div className="pt-2">
            <SegmentedTabs tabs={tabs} value={status} onChange={setStatus} ariaLabel="Application status" />
          </div>
        </div>
      }
      search={
        <SearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Name or phone"
          aria-label="Search applications"
        />
      }
      columns={columns}
      data={list.items}
      keyExtractor={(row) => row.id}
      onRowClick={(row) => navigate(`/delivery/applications/${row.id}`)}
      isLoading={list.isLoading}
      error={list.error}
      onRetry={() => void list.refresh()}
      emptyTitle={q ? "No applications match that search" : emptyCopy[status].title}
      emptyDescription={q ? "Check the spelling, or search by phone number." : emptyCopy[status].description}
      pagination={{
        page: list.page,
        pageSize: PAGE_SIZE,
        onPageChange: list.goToPage,
        hasMore: list.hasMore,
        isLoadingPage: list.isLoadingPage,
        loadedLabel: `${list.items.length} loaded`,
      }}
    />
  );
}

export function RidersPage() {
  return <RosterSection />;
}

export function RiderApplicationsPage() {
  return <ApplicationsSection />;
}

export default RidersPage;

import {
  ArrowLeft,
  Mail,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  RefreshCw,
  Store as StoreIcon,
  Warehouse,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { useBulkAction } from "@/hooks/useBulkAction";
import { useNavigate } from "react-router-dom";

import { getCategories } from "@/api/categoriesApi";
import { getMarkets } from "@/api/marketsApi";
import {
  createStore,
  getStore,
  getStoresPage,
  updateStoreStatus,
  updateStoreVerification,
  fetchStoreCertificate,
  deleteStore,
  restoreStore,
  type CreateStoreInput,
} from "@/api/storesApi";
import { AdminHeaderActions, HeaderActionButton } from "@/components/admin/AdminShell";
import { DirectoryPage } from "@/components/directory/DirectoryPage";
import { SelectionAction, SelectionBar } from "@/components/directory/SelectionBar";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill } from "@/components/directory/StatePill";
import { labelForStatus, labelForStoreStatus, toneForStatus } from "@/components/directory/statusTone";
import { DetailField, DetailFields, DetailSection, DetailStack } from "@/components/ui/DetailList";
import {
  StoreLocationCell,
  StoreMark,
  StoreMarketBadge,
  StoresDirectorySkeleton,
  StoreTableActions,
  StoreVerificationCell,
} from "@/components/stores/StoresDirectoryUi";
import { TABLE_ACTIONS_COLUMN_CLASS } from "@/components/ui/IconButton";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { LoadingState } from "@/components/ui/LoadingState";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { SectionCard } from "@/components/ui/SectionCard";
import { Button } from "@/components/ui/Button";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useInfiniteAdminList } from "@/hooks/useInfiniteAdminList";
import { useToast } from "@/hooks/useToast";
import type { AdminStoreDetail, Category, Market, Store, StoreStatus } from "@/types";
import { formatCurrency, formatDate, formatDateTime } from "@/utils/format";
import { formatPaginationRange } from "@/utils/paginationUi";
import {
  buildStoreDirectorySnapshot,
  filterStoresByTab,
  type StoreDirectoryTab,
} from "@/utils/storeMetrics";

const STORE_TABS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "draft", label: "Draft" },
  { id: "suspended", label: "Suspended" },
  // The two jobs with a clock on them. A certificate nobody reads leaves a shop
  // unable to withdraw, and a closed shop stops being recoverable once its
  // grace period runs out -- neither should need looking for.
  { id: "awaiting-review", label: "Awaiting review" },
  { id: "closed", label: "Closed" },
] as const;

const TOOLBAR_CONTROL_CLASS =
  "h-10 w-full rounded-card border border-line bg-surface px-3 text-sm";

type StoreFormState = {
  name: string;
  description: string;
  category: string;
  marketId: string;
  location: string;
  region: string;
  city: string;
  audienceSlugs: string[];
  status: StoreStatus;
  logoImageFile: File | null;
  bannerImageFile: File | null;
};

const AUDIENCES = ["ladies", "gents", "kids"];

const DEFAULT_FORM_STATE: StoreFormState = {
  name: "",
  description: "",
  category: "",
  marketId: "",
  location: "",
  region: "",
  city: "",
  audienceSlugs: [],
  status: "active",
  logoImageFile: null,
  bannerImageFile: null,
};

function AudienceChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`max-sm:min-h-10 inline-flex h-8 items-center rounded-chip border px-3 text-[13px] font-medium transition-colors ${
        active
          ? "border-ink bg-navSelected text-ink"
          : "border-line bg-surface text-textMuted hover:border-lineStrong hover:text-ink"
      }`}
    >
      {label.charAt(0).toUpperCase() + label.slice(1)}
    </button>
  );
}

export function FullStoresPage() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    items: stores,
    isLoading,
    page,
    pageSize,
    isLoadingPage,
    hasMore,
    error,
    goToPage,
    refresh,
    replaceItem,
    setItems,
  } = useInfiniteAdminList({
    loadPage: getStoresPage,
    getId: (store) => store.id,
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<StoreDirectoryTab>("all");
  const [selectedStoreSummary, setSelectedStoreSummary] = useState<Store | null>(null);
  const [selectedStore, setSelectedStore] = useState<AdminStoreDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Store | null>(null);
  const [verificationTarget, setVerificationTarget] = useState<Store | null>(null);
  const [closeTarget, setCloseTarget] = useState<Store | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<Store | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [form, setForm] = useState<StoreFormState>(DEFAULT_FORM_STATE);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  const loadReferenceData = useCallback(async () => {
    if (!token) return;
    try {
      const [categoryList, marketList] = await Promise.all([
        getCategories(token),
        getMarkets(token),
      ]);
      setCategories(categoryList);
      setMarkets(marketList);
    } catch {
      // reference pickers are optional
    }
  }, [token]);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    return () => {
      if (logoPreview) {
        URL.revokeObjectURL(logoPreview);
      }
      if (bannerPreview) {
        URL.revokeObjectURL(bannerPreview);
      }
    };
  }, [bannerPreview, logoPreview]);

  const snapshot = useMemo(() => buildStoreDirectorySnapshot(stores), [stores]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<StoreStatus | null>(null);
  const bulk = useBulkAction();

  const toggleRow = useCallback((id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = useCallback((ids: string[]) => {
    setSelectedIds((previous) => {
      const allSelected = ids.length > 0 && ids.every((id) => previous.has(id));
      if (allSelected) {
        const next = new Set(previous);
        ids.forEach((id) => next.delete(id));
        return next;
      }
      return new Set([...previous, ...ids]);
    });
  }, []);

  /** Apply one status to every selected store, one request at a time. */
  async function runBulkStatus() {
    if (!token || !bulkStatus) return;
    const targets = filteredStores.filter((store) => selectedIds.has(store.id));
    await bulk.run({
      items: targets,
      noun: "store",
      verb: bulkStatus === "suspended" ? "suspended" : "activated",
      perform: async (store) => {
        replaceItem(await updateStoreStatus(token, store.id, bulkStatus));
      },
    });
    setBulkStatus(null);
    setSelectedIds(new Set());
  }

  const filteredStores = useMemo(() => {
    const tabbed = filterStoresByTab(stores, activeTab);
    return tabbed.filter((store) => {
      const haystack = [store.name, store.category, store.city, store.region, store.location]
        .join(" ")
        .toLowerCase();
      const matchesQuery = haystack.includes(query.trim().toLowerCase());
      const matchesStatus = statusFilter === "all" ? true : store.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [activeTab, query, statusFilter, stores]);

  const listSummary = `${formatPaginationRange({ page, pageSize, itemCount: filteredStores.length })}${
    hasMore ? ", more pages available" : ""
  }`;

  const activeTabLabel = STORE_TABS.find((tab) => tab.id === activeTab)?.label ?? "All";

  const marketLinkedCount = useMemo(
    () => stores.filter((store) => Boolean(store.marketId)).length,
    [stores],
  );

  const handleViewStore = useCallback(
    async (store: Store) => {
      if (!token) return;
      setSelectedStoreSummary(store);
      setSelectedStore(null);
      setDetailError(null);
      setIsDetailLoading(true);
      try {
        const detail = await getStore(token, store.id);
        setSelectedStore(detail);
      } catch (loadError) {
        const message =
          loadError instanceof Error ? loadError.message : "Unable to load store details.";
        setDetailError(message);
        showToast({
          title: "Unable to load store",
          description: message,
          tone: "error",
        });
      } finally {
        setIsDetailLoading(false);
      }
    },
    [showToast, token],
  );

  function resetCreateState() {
    setForm(DEFAULT_FORM_STATE);
    if (logoPreview) {
      URL.revokeObjectURL(logoPreview);
    }
    if (bannerPreview) {
      URL.revokeObjectURL(bannerPreview);
    }
    setLogoPreview(null);
    setBannerPreview(null);
  }

  function updateForm<K extends keyof StoreFormState>(key: K, value: StoreFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleAudience(slug: string) {
    setForm((current) => ({
      ...current,
      audienceSlugs: current.audienceSlugs.includes(slug)
        ? current.audienceSlugs.filter((item) => item !== slug)
        : [...current.audienceSlugs, slug],
    }));
  }

  async function handleCreateStore() {
    if (!token) return;
    if (!form.name.trim() || !form.category.trim() || !form.region.trim() || !form.city.trim()) {
      showToast({
        title: "Missing store details",
        description: "Name, category, region, and city are required.",
        tone: "error",
      });
      return;
    }

    setCreateLoading(true);
    try {
      const payload: CreateStoreInput = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        marketId: form.marketId || null,
        location: form.location.trim() || null,
        region: form.region.trim(),
        city: form.city.trim(),
        audienceSlugs: form.audienceSlugs.length ? form.audienceSlugs : null,
        status: form.status,
        logoImageFile: form.logoImageFile,
        bannerImageFile: form.bannerImageFile,
      };
      const created = await createStore(token, payload);
      setItems((current) => [created, ...current]);
      showToast({
        title: "Store created",
        description: `${created.name} is ready for product population on ODOS.`,
        tone: "success",
      });
      setIsCreateOpen(false);
      resetCreateState();
    } catch (createError) {
      showToast({
        title: "Unable to create store",
        description: createError instanceof Error ? createError.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleVerificationUpdate() {
    if (!token || !verificationTarget) return;
    const granting = verificationTarget.verificationStatus !== "verified";
    setActionLoading(true);
    try {
      replaceItem(await updateStoreVerification(token, verificationTarget.id, granting));
      showToast({
        title: granting ? "Business verified" : "Verified badge removed",
        description: granting
          ? `${verificationTarget.name} now carries the verified badge and can withdraw.`
          : `${verificationTarget.name} no longer carries the badge. Its certificate is kept on file.`,
        tone: "success",
      });
      setVerificationTarget(null);
    } catch (error) {
      // The server refuses to verify a shop with no certificate. That message
      // is worth showing verbatim rather than replacing with a generic one.
      showToast({
        title: "Unable to update verification",
        description: error instanceof Error ? error.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleViewCertificate(store: Store) {
    if (!token) return;
    try {
      const { url } = await fetchStoreCertificate(token, store.id);
      window.open(url, "_blank", "noopener,noreferrer");
      // Freed once the new tab has had the chance to read it. Revoking straight
      // away races the open and the tab lands on nothing.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      showToast({
        title: "Unable to open the certificate",
        description: error instanceof Error ? error.message : "Please try again.",
        tone: "error",
      });
    }
  }

  async function handleCloseStore() {
    if (!token || !closeTarget) return;
    setActionLoading(true);
    try {
      replaceItem(await deleteStore(token, closeTarget.id));
      showToast({
        title: "Store closed",
        description: `${closeTarget.name} and its products are off the marketplace. You can restore it from the Closed tab.`,
        tone: "success",
      });
      setCloseTarget(null);
    } catch (error) {
      // Refusals here are deliberate: an undelivered order or an unpaid balance
      // is an obligation that outlives the decision to close the shop.
      showToast({
        title: "Unable to close this store",
        description: error instanceof Error ? error.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleRestoreStore() {
    if (!token || !restoreTarget) return;
    setActionLoading(true);
    try {
      replaceItem(await restoreStore(token, restoreTarget.id));
      showToast({
        title: "Store restored",
        description: `${restoreTarget.name} is back, suspended, so you can check it before it trades again.`,
        tone: "success",
      });
      setRestoreTarget(null);
    } catch (error) {
      showToast({
        title: "Unable to restore this store",
        description: error instanceof Error ? error.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleStatusUpdate(nextStatus: StoreStatus) {
    if (!token || !statusTarget) return;
    setActionLoading(true);
    try {
      const updated = await updateStoreStatus(token, statusTarget.id, nextStatus);
      replaceItem(updated);
      showToast({
        title: nextStatus === "suspended" ? "Store suspended" : "Store updated",
        description: `${statusTarget.name} is now ${nextStatus}.`,
        tone: "success",
      });
      setStatusTarget(null);
    } catch (updateError) {
      showToast({
        title: "Unable to update store",
        description: updateError instanceof Error ? updateError.message : "Please try again.",
        tone: "error",
      });
    } finally {
      setActionLoading(false);
    }
  }

  const columns = useMemo<Array<DirectoryColumn<Store>>>(
    () => [
      {
        key: "store",
        header: "Store",
        sortable: true,
        className: "min-w-[14rem]",
        render: (store) => (
          <div className="flex min-w-0 items-center gap-3">
            <StoreMark name={store.name} logoUrl={store.logoImage} />
            <div className="min-w-0">
              <p className="truncate font-medium text-textStrong">{store.name}</p>
              <p className="truncate text-xs text-textMuted">{store.category}</p>
            </div>
          </div>
        ),
      },
      {
        key: "location",
        header: "Location",
        className: "min-w-[10rem]",
        render: (store) => <StoreLocationCell store={store} />,
      },
      {
        key: "market",
        header: "Market",
        className: "min-w-[9rem]",
        render: (store) => (
          <StoreMarketBadge
            name={markets.find((market) => market.id === store.marketId)?.name ?? "Unassigned"}
          />
        ),
      },
      {
        key: "created",
        header: "Created",
        sortable: true,
        className: "w-[8rem] whitespace-nowrap text-sm text-textMuted",
        render: (store) => formatDate(store.createdAt),
      },
      {
        key: "status",
        header: "Status",
        className: "w-[8rem]",
        render: (store) => (
          <StatePill label={labelForStoreStatus(store.status, store.suspensionCause)} tone={toneForStatus(store.status)} />
        ),
      },
      {
        key: "verification",
        header: "Verification",
        className: "w-[10rem]",
        render: (store) => <StoreVerificationCell store={store} />,
      },
      {
        key: "actions",
        header: "Action",
        className: TABLE_ACTIONS_COLUMN_CLASS,
        render: (store) => (
          <StoreTableActions
            store={store}
            onPreview={() => void handleViewStore(store)}
            onDossier={() => navigate(`/stores/full/${store.id}`)}
            onToggleStatus={() => setStatusTarget(store)}
            onViewCertificate={() => void handleViewCertificate(store)}
            onToggleVerification={() => setVerificationTarget(store)}
            onDelete={() => setCloseTarget(store)}
            onRestore={() => setRestoreTarget(store)}
          />
        ),
      },
    ],
    [handleViewStore, markets, navigate],
  );

  if (isLoading && stores.length === 0) {
    return <StoresDirectorySkeleton />;
  }

  return (
    <DirectoryPage
      onRowClick={(store) => navigate(`/stores/full/${store.id}`)}
      eyebrow="Stores"
      title="Stores"
      description="Every storefront on ODOS, with location, market and visibility status."
      backRoute="/stores"
      onRefresh={() => void refresh()}
      refreshing={isLoading}
      headerActions={
        <HeaderActionButton leftIcon={<Plus className="size-4" />} onClick={() => setIsCreateOpen(true)}>
          Create store
        </HeaderActionButton>
      }
      metrics={[
        {
          label: "Stores",
          value: snapshot.total.toLocaleString(),
          icon: StoreIcon,
          caption: `${marketLinkedCount} linked to a market`,
        },
        {
          label: "Live shops",
          value: snapshot.active.toLocaleString(),
          icon: StoreIcon,
          tone: "success",
          caption: "Visible to shoppers",
        },
        {
          label: "Draft",
          value: snapshot.draft.toLocaleString(),
          icon: Warehouse,
          caption: "Not customer-visible",
        },
        {
          label: "Suspended",
          value: snapshot.suspended.toLocaleString(),
          icon: PauseCircle,
          tone: "warning",
          caption: "Needs review",
        },
      ]}
      search={
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Store, city or category"
        />
      }
      filters={
        <FilterSelect
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          options={[
            { label: "All statuses", value: "all" },
            { label: "Active", value: "active" },
            { label: "Draft", value: "draft" },
            { label: "Suspended", value: "suspended" },
          ]}
        />
      }
      tabs={
        <SegmentedTabs
          ariaLabel="Filter stores"
          tabs={STORE_TABS.map((tab) => ({
            value: tab.id,
            label: tab.label,
            count: filterStoresByTab(stores, tab.id).length,
          }))}
          value={activeTab}
          onChange={(value) => setActiveTab(value as StoreDirectoryTab)}
        />
      }
      cardTitle={`${activeTabLabel} stores`}
      count={filteredStores.length}
      listSummary={listSummary}
      columns={columns}
      data={filteredStores}
      keyExtractor={(store) => store.id}
      selectedIds={selectedIds}
      onToggleRow={toggleRow}
      onToggleAll={toggleAll}
      isLoading={isLoading}
      error={error}
      onRetry={() => void refresh()}
      emptyTitle="No stores found"
      emptyDescription="Clear the filters or create a store."
      pagination={{
        page,
        pageSize,
        onPageChange: goToPage,
        hasMore,
        isLoadingPage,
        loadedLabel: `per page, ${stores.length} loaded`,
      }}
    >
      <Modal
        open={isCreateOpen}
        onClose={() => {
          if (!createLoading) {
            setIsCreateOpen(false);
            resetCreateState();
          }
        }}
        title="Create store"
        description="Set up an ODOS storefront, choose its category, attach a market if needed, and prepare it for product assignment."
        footer={
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              className="min-h-10 w-full sm:min-w-[8.5rem] sm:w-auto"
              onClick={() => {
                setIsCreateOpen(false);
                resetCreateState();
              }}
              disabled={createLoading}
            >
              Cancel
            </Button>
            <Button
              className="min-h-10 w-full sm:min-w-[10.5rem] sm:w-auto"
              onClick={() => void handleCreateStore()}
              isLoading={createLoading}
            >
              Create store
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-textStrong">Store name</label>
            <input
              className="app-input"
              value={form.name}
              onChange={(event) => updateForm("name", event.target.value)}
              placeholder="ODOS Fashion Hub"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-textStrong">Category</label>
            <select
              className="app-select"
              value={form.category}
              onChange={(event) => updateForm("category", event.target.value)}
            >
              <option value="" className="bg-panel">Select category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.name} className="bg-panel">
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-textStrong">Market</label>
            <select
              className="app-select"
              value={form.marketId}
              onChange={(event) => updateForm("marketId", event.target.value)}
            >
              <option value="" className="bg-panel">Not assigned</option>
              {markets.map((market) => (
                <option key={market.id} value={market.id} className="bg-panel">
                  {market.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-textStrong">Region</label>
            <input
              className="app-input"
              value={form.region}
              onChange={(event) => updateForm("region", event.target.value)}
              placeholder="Greater Accra"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-textStrong">City</label>
            <input
              className="app-input"
              value={form.city}
              onChange={(event) => updateForm("city", event.target.value)}
              placeholder="Accra"
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <label className="block text-sm font-medium text-textStrong">Location</label>
            <input
              className="app-input"
              value={form.location}
              onChange={(event) => updateForm("location", event.target.value)}
              placeholder="Makola Market, Block C, Shop 18"
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <label className="block text-sm font-medium text-textStrong">Description</label>
            <textarea
              className="app-textarea min-h-28"
              value={form.description}
              onChange={(event) => updateForm("description", event.target.value)}
              placeholder="What the store sells, opening hours, anything shoppers should know."
            />
          </div>

          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-2">
              <StoreIcon className="size-4 text-textMuted" />
              <label className="block text-sm font-medium text-textStrong">Audience focus</label>
            </div>
            <div className="rounded-3xl border border-line bg-surfaceMuted p-4">
              <div className="flex flex-wrap gap-3">
                {AUDIENCES.map((audience) => (
                  <AudienceChip
                    key={audience}
                    label={audience}
                    active={form.audienceSlugs.includes(audience)}
                    onClick={() => toggleAudience(audience)}
                  />
                ))}
              </div>
              <p className="mt-3 text-xs text-textMuted">
                Leave unselected if the store should serve all shoppers.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-textStrong">Status</label>
            <select
              className="app-select"
              value={form.status}
              onChange={(event) => updateForm("status", event.target.value as StoreStatus)}
            >
              <option value="active" className="bg-panel">Active</option>
              <option value="draft" className="bg-panel">Draft</option>
              <option value="suspended" className="bg-panel">Suspended</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-textStrong">Store logo</label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                updateForm("logoImageFile", file);
                if (logoPreview) {
                  URL.revokeObjectURL(logoPreview);
                }
                setLogoPreview(file ? URL.createObjectURL(file) : null);
                event.target.value = "";
              }}
              className="block w-full text-sm text-textMuted file:mr-4 file:rounded-card file:border-0 file:bg-surfaceMuted file:px-4 file:py-2 file:text-sm file:font-medium file:text-textStrong hover:file:bg-line"
            />
          </div>

          <div className="space-y-2 md:col-span-2">
            <label className="block text-sm font-medium text-textStrong">Banner image</label>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                updateForm("bannerImageFile", file);
                if (bannerPreview) {
                  URL.revokeObjectURL(bannerPreview);
                }
                setBannerPreview(file ? URL.createObjectURL(file) : null);
                event.target.value = "";
              }}
              className="block w-full text-sm text-textMuted file:mr-4 file:rounded-card file:border-0 file:bg-surfaceMuted file:px-4 file:py-2 file:text-sm file:font-medium file:text-textStrong hover:file:bg-line"
            />
          </div>

          <div className="md:col-span-2 rounded-card border border-line bg-surfaceMuted p-5">
            <p className="text-sm font-semibold text-textStrong">Storefront preview</p>
            <div className="mt-4 overflow-hidden rounded-3xl border border-line bg-surface">
              <div className="h-40 w-full bg-surfaceMuted">
                {bannerPreview ? (
                  <img src={bannerPreview} alt="Banner preview" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-textMuted">
                    Banner preview
                  </div>
                )}
              </div>
              <div className="flex items-center gap-4 p-4">
                <div className="-mt-12 size-20 overflow-hidden rounded-3xl border-4 border-surface bg-surfaceMuted">
                  {logoPreview ? (
                    <img src={logoPreview} alt="Logo preview" className="size-full object-cover" />
                  ) : (
                    <div className="flex size-full items-center justify-center text-xs text-textMuted">
                      Logo
                    </div>
                  )}
                </div>
                <div className="flex-1 pt-2">
                  <p className="text-lg font-semibold text-textStrong">
                    {form.name.trim() || "Store name"}
                  </p>
                  <p className="mt-1 text-sm text-textMuted">
                    {form.category || "Category"} {form.city.trim() ? `· ${form.city.trim()}` : ""}
                  </p>
                  <p className="mt-2 text-xs text-textSubtle">
                    {(form.audienceSlugs.length ? form.audienceSlugs.join(", ") : "all shoppers").toUpperCase()}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(selectedStoreSummary)}
        onClose={() => {
          setSelectedStoreSummary(null);
          setSelectedStore(null);
          setDetailError(null);
          setIsDetailLoading(false);
        }}
        title={selectedStore?.name ?? selectedStoreSummary?.name ?? "Store preview"}
        description="Snapshot before opening the full dossier."
        size="xl"
        footer={
          selectedStoreSummary ? (
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                className="min-h-10 w-full sm:min-w-[8.5rem] sm:w-auto"
                onClick={() => {
                  setSelectedStoreSummary(null);
                  setSelectedStore(null);
                  setDetailError(null);
                  setIsDetailLoading(false);
                }}
              >
                Close
              </Button>
              <Button
                className="min-h-10 w-full sm:min-w-[10.5rem] sm:w-auto"
                onClick={() => navigate(`/stores/full/${selectedStoreSummary.id}`)}
              >
                Open dossier
              </Button>
            </div>
          ) : null
        }
      >
        {isDetailLoading ? (
          <LoadingState label="Loading store details..." />
        ) : detailError ? (
          <ErrorState
            description={detailError}
            onRetry={() => selectedStoreSummary && void handleViewStore(selectedStoreSummary)}
          />
        ) : selectedStore ? (
          <DetailStack>
            <div className="space-y-5 border-b border-line/90 pb-8">
              <div className="h-36 w-full overflow-hidden rounded-lg bg-surfaceMuted">
                {selectedStore.bannerImage ? (
                  <img
                    src={selectedStore.bannerImage}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-textMuted">
                    No banner uploaded
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-surfaceMuted ring-1 ring-line/80">
                    {selectedStore.logoImage ? (
                      <img
                        src={selectedStore.logoImage}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center text-xs text-textMuted">
                        Logo
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-textStrong">{selectedStore.name}</h3>
                      <StatePill label={labelForStoreStatus(selectedStore.status, selectedStore.suspensionCause)} tone={toneForStatus(selectedStore.status)} />
                    </div>
                    <p className="text-sm text-textMuted">{selectedStore.category}</p>
                    <p className="text-sm text-textMuted">
                      {selectedStore.marketName ?? "No market"}
                      {", "}
                      {selectedStore.audienceSlugs?.join(", ") ?? "All shoppers"}
                    </p>
                  </div>
                </div>
                <DetailFields columns={3} className="lg:max-w-md">
                  <DetailField emphasize label="Products" value={String(selectedStore.stats.totalProducts)} />
                  <DetailField label="Orders" value={String(selectedStore.stats.totalOrders)} />
                  <DetailField emphasize label="Sales" value={formatCurrency(selectedStore.stats.totalSales)} />
                </DetailFields>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-10 xl:grid-cols-2">
              <DetailSection title="Store profile">
                <DetailFields columns={2}>
                  <DetailField label="Status" value={selectedStore.status} />
                  <DetailField label="Category" value={selectedStore.category} />
                  <DetailField label="Market" value={selectedStore.marketName ?? "Not assigned"} />
                  <DetailField label="Location" value={selectedStore.location ?? "Not set"} />
                  <DetailField label="City" value={selectedStore.city} />
                  <DetailField label="Region" value={selectedStore.region} />
                  <DetailField
                    label="Audience"
                    value={selectedStore.audienceSlugs?.join(", ") ?? "All shoppers"}
                  />
                  <DetailField label="Created" value={formatDateTime(selectedStore.createdAt)} />
                  <DetailField label="Updated" value={formatDateTime(selectedStore.updatedAt)} />
                  <DetailField
                    label="Description"
                    value={selectedStore.description}
                    className="sm:col-span-2"
                  />
                </DetailFields>
              </DetailSection>

              <DetailSection title="Vendor">
                <DetailFields columns={2}>
                  <DetailField label="Vendor name" value={selectedStore.vendorName ?? "Admin managed"} />
                  <DetailField label="Vendor email" value={selectedStore.vendorEmail ?? "Not linked"} />
                  <DetailField
                    label="Vendor phone"
                    value={selectedStore.vendorPhoneNumber ?? "Not linked"}
                  />
                  <DetailField
                    label="Linked vendor id"
                    value={selectedStore.vendorId ?? "Not linked"}
                  />
                </DetailFields>
              </DetailSection>
            </div>

            <DetailSection title="Product counts">
              <DetailFields columns={2}>
                <DetailField label="Total products" value={String(selectedStore.stats.totalProducts)} />
                <DetailField label="Active products" value={String(selectedStore.stats.activeProducts)} />
                <DetailField label="Pending products" value={String(selectedStore.stats.pendingProducts)} />
                <DetailField label="Hidden products" value={String(selectedStore.stats.hiddenProducts)} />
              </DetailFields>
            </DetailSection>

            <DetailSection title="Products in this store">
              {selectedStore.products.length === 0 ? (
                <EmptyState
                  title="No products yet"
                  description="This store has not received any products yet."
                />
              ) : (
                <ul className="divide-y divide-line/80">
                  {selectedStore.products.map((product) => (
                    <li key={product.id} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                      <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-surfaceMuted">
                        {product.images[0] ? (
                          <img src={product.images[0]} alt={product.name} className="size-full object-cover" />
                        ) : (
                          <div className="flex size-full items-center justify-center text-xs text-textMuted">
                            No image
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-medium text-textStrong">{product.name}</p>
                            <p className="text-sm text-textMuted">
                              {product.category}
                              {product.subcategory ? `, ${product.subcategory}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatePill label={labelForStatus(product.status)} tone={toneForStatus(product.status)} />
                            <span className="text-sm font-semibold tabular-nums text-textStrong">
                              {formatCurrency(product.price)}
                            </span>
                          </div>
                        </div>
                        <DetailFields columns={3} className="mt-2">
                          <DetailField label="Stock" value={String(product.stock)} />
                          <DetailField label="Discount" value={product.discount ?? "—"} />
                          <DetailField label="Updated" value={formatDate(product.updatedAt)} />
                        </DetailFields>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </DetailSection>
          </DetailStack>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={() =>
          void handleStatusUpdate(statusTarget?.status === "suspended" ? "active" : "suspended")
        }
        title={statusTarget?.status === "suspended" ? "Activate store" : "Suspend store"}
        description={
          statusTarget?.status === "suspended"
            ? `Reactivate ${statusTarget.name} and allow it to appear normally in the marketplace.`
            : `Suspend ${statusTarget?.name} while the store is being reviewed or corrected.`
        }
        confirmLabel={statusTarget?.status === "suspended" ? "Activate store" : "Suspend store"}
        confirmVariant={statusTarget?.status === "suspended" ? "primary" : "danger"}
        isLoading={actionLoading}
      />

      {/* Granting says what it unlocks, because the three limits are the whole
          point of the badge and an admin should know what they are handing over.
          Removing says the certificate is kept -- it is the record of what was
          accepted, and that matters most when the decision is being reversed. */}
      <ConfirmDialog
        open={Boolean(verificationTarget)}
        onClose={() => setVerificationTarget(null)}
        onConfirm={() => void handleVerificationUpdate()}
        title={
          verificationTarget?.verificationStatus === "verified"
            ? "Remove verified badge"
            : "Verify this business"
        }
        description={
          verificationTarget?.verificationStatus === "verified"
            ? `${verificationTarget.name} loses its badge and can no longer join campaigns or withdraw. Its certificate stays on file.`
            : `Confirm you have read ${verificationTarget?.name}'s business certificate. They get the verified badge, and can join campaigns and withdraw their earnings.`
        }
        confirmLabel={
          verificationTarget?.verificationStatus === "verified" ? "Remove badge" : "Verify business"
        }
        confirmVariant={
          verificationTarget?.verificationStatus === "verified" ? "danger" : "primary"
        }
        isLoading={actionLoading}
      />

      {/* Named "close" rather than "delete": the rows stay, past orders keep
          their records, and it can be undone for a grace period. Calling it
          deletion would describe something more final than what happens. */}
      <ConfirmDialog
        open={Boolean(closeTarget)}
        onClose={() => setCloseTarget(null)}
        onConfirm={() => void handleCloseStore()}
        title="Close this store"
        description={`${closeTarget?.name} and all of its products come off the marketplace immediately. Past orders keep their records. You can restore it from the Closed tab for a short period, after which it is permanent.`}
        confirmLabel="Close store"
        confirmVariant="danger"
        isLoading={actionLoading}
      />

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => void handleRestoreStore()}
        title="Restore this store"
        description={`${restoreTarget?.name} comes back suspended rather than live, so you can check it over before it trades again. Its products return with it.`}
        confirmLabel="Restore store"
        confirmVariant="primary"
        isLoading={actionLoading}
      />

      {/* Activate leads: reinstating is the safe direction, and suspending a
          batch of shops is the one that takes them off the marketplace. */}
      <SelectionBar
        count={selectedIds.size}
        noun="store"
        onClear={() => setSelectedIds(new Set())}
      >
        <SelectionAction
          icon={<PlayCircle className="size-4" />}
          onClick={() => setBulkStatus("active")}
        >
          Activate
        </SelectionAction>
        <SelectionAction
          icon={<PauseCircle className="size-4" />}
          onClick={() => setBulkStatus("suspended")}
        >
          Suspend
        </SelectionAction>
      </SelectionBar>

      <ConfirmDialog
        open={Boolean(bulkStatus)}
        onClose={() => setBulkStatus(null)}
        onConfirm={() => void runBulkStatus()}
        title={
          bulkStatus === "suspended"
            ? `Suspend ${selectedIds.size} ${selectedIds.size === 1 ? "store" : "stores"}?`
            : `Activate ${selectedIds.size} ${selectedIds.size === 1 ? "store" : "stores"}?`
        }
        description={
          bulkStatus === "suspended"
            ? "Their storefronts stop appearing to shoppers and no new orders can be placed. Existing orders are unaffected."
            : "They return to the marketplace and can take orders again."
        }
        confirmLabel={bulk.label(bulkStatus === "suspended" ? "Suspend" : "Activate")}
        confirmVariant={bulkStatus === "suspended" ? "danger" : "primary"}
        isLoading={bulk.isRunning}
      />
    </DirectoryPage>
  );
}

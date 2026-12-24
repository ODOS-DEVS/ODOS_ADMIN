import clsx from "clsx";
import { Bike, ListChecks, Settings2, Store } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getVendorFleetsPage, updateVendorFleet } from "@/api/deliveryAdminApi";
import { ModeTag } from "@/components/delivery/DeliveryUi";
import { DirectorySection } from "@/components/directory/DirectorySection";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { RowMenu, type RowMenuItem } from "@/components/ui/RowMenu";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePaginatedAdminList } from "@/hooks/usePaginatedAdminList";
import { useToast } from "@/hooks/useToast";
import type { VendorDeliveryMode, VendorFleetItem } from "@/types/delivery";
import type { AdminListParams } from "@/types/pagination";
import { MODE_META } from "@/utils/deliveryLabels";
import { formatDate } from "@/utils/format";

const PAGE_SIZE = 25;
const MODES: VendorDeliveryMode[] = ["own", "odos", "hybrid"];

function EditModeDialog({
  store,
  onClose,
  onSaved,
}: {
  store: VendorFleetItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const minutesId = useId();
  const [mode, setMode] = useState<VendorDeliveryMode>("own");
  const [minutes, setMinutes] = useState("10");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!store) return;
    setMode(store.deliveryMode);
    setMinutes(String(store.hybridFallbackMinutes));
    setError(null);
  }, [store]);

  const minutesValue = Number(minutes);
  const minutesError =
    mode === "hybrid" && (!Number.isInteger(minutesValue) || minutesValue < 2 || minutesValue > 120)
      ? "Enter whole minutes between 2 and 120."
      : undefined;
  const unchanged =
    store !== null &&
    mode === store.deliveryMode &&
    (mode !== "hybrid" || minutesValue === store.hybridFallbackMinutes);

  async function save() {
    if (!token || !store || minutesError || unchanged) return;
    setIsSaving(true);
    setError(null);
    try {
      await updateVendorFleet(token, store.storeId, {
        deliveryMode: mode,
        ...(mode === "hybrid" ? { hybridFallbackMinutes: minutesValue } : {}),
      });
      showToast({
        title: "Delivery mode saved",
        description: `${store.storeName}: ${MODE_META[mode].label.toLowerCase()}. New orders follow it from now on.`,
        tone: "success",
      });
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The change wasn't saved. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(store)}
      title="Who delivers this store's orders?"
      description={store ? `${store.storeName}. Orders already on their way aren't affected; new orders follow the new choice.` : undefined}
      onClose={isSaving ? () => undefined : onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} isLoading={isSaving} disabled={Boolean(minutesError) || unchanged}>
            Save delivery mode
          </Button>
        </div>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset>
          <legend className="sr-only">Delivery mode</legend>
          <div className="grid grid-cols-1 gap-2">
            {MODES.map((value) => {
              const checked = mode === value;
              return (
                <label
                  key={value}
                  className={clsx(
                    "flex min-h-14 cursor-pointer items-start gap-3 rounded-card border px-3.5 py-3 transition-colors",
                    checked ? "border-ink bg-surfaceMuted" : "border-line hover:border-lineStrong",
                  )}
                >
                  <input
                    type="radio"
                    name="delivery-mode"
                    value={value}
                    checked={checked}
                    onChange={() => setMode(value)}
                    className="mt-1 size-4 shrink-0 accent-accent"
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-ink">
                      {MODE_META[value].label}
                      {store?.deliveryMode === value ? <span className="font-normal text-textMuted"> (current)</span> : null}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-textMuted">{MODE_META[value].description}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {mode === "hybrid" ? (
          <FormField
            label="Minutes the store's riders get first"
            htmlFor={minutesId}
            required
            error={minutesError}
            helper="If none of them claims it in this time, ODOS riders can take it. Between 2 and 120."
          >
            <input
              id={minutesId}
              type="number"
              inputMode="numeric"
              min={2}
              max={120}
              step={1}
              className="app-input sm:w-40"
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
          </FormField>
        ) : null}

        {mode === "hybrid" && store && store.riderCount === 0 ? (
          <InlineAlert tone="warning">
            This store has no riders of its own yet, so its orders will go straight to ODOS riders until it invites some.
          </InlineAlert>
        ) : null}
        {mode === "own" && store && store.deliveryMode !== "own" ? (
          <InlineAlert>
            ODOS riders stop getting this store's orders. The store can still ask for an ODOS rider on a single order.
          </InlineAlert>
        ) : null}
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      </form>
    </Modal>
  );
}

export function VendorFleetsPage() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { can, deniedReason } = useAdminPermissions();
  const canEdit = can("delivery.manage_settings");
  const [mode, setMode] = useState<VendorDeliveryMode | "all">("all");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [editing, setEditing] = useState<VendorFleetItem | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadPage = useCallback(
    async (authToken: string, page: AdminListParams) => {
      const result = await getVendorFleetsPage(
        authToken,
        { mode, q: q || undefined },
        { limit: page.limit ?? PAGE_SIZE, offset: page.offset ?? 0 },
      );
      if ((page.offset ?? 0) === 0) setTotal(result.total);
      return result;
    },
    [mode, q],
  );

  const list = usePaginatedAdminList<VendorFleetItem>({
    loadPage,
    getId: (row) => row.storeId,
    pageSize: PAGE_SIZE,
    enabled: Boolean(token),
    resetKey: `${mode}|${q}`,
  });

  const columns = useMemo<Array<DirectoryColumn<VendorFleetItem>>>(
    () => [
      {
        key: "store",
        header: "Store",
        className: "min-w-[12rem]",
        render: (row) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{row.storeName}</p>
            <p className="truncate text-xs text-textMuted">{row.city ?? "City not set"}</p>
          </div>
        ),
      },
      {
        key: "mode",
        header: "Who delivers",
        className: "min-w-[11rem]",
        render: (row) => (
          <div>
            <ModeTag mode={row.deliveryMode} />
            {row.deliveryMode === "hybrid" ? (
              <p className="mt-0.5 text-xs text-textMuted">ODOS after {row.hybridFallbackMinutes} min</p>
            ) : row.deliveryMode === "odos" && row.odosDeliverySince ? (
              <p className="mt-0.5 text-xs text-textMuted">Since {formatDate(row.odosDeliverySince)}</p>
            ) : null}
          </div>
        ),
      },
      {
        key: "riders",
        header: "Own riders",
        className: "w-[8rem]",
        render: (row) =>
          row.riderCount ? (
            <div>
              <p className="tabular-nums text-ink">{row.riderCount}</p>
              <p className="text-xs tabular-nums text-textMuted">{row.ridersOnline} online</p>
            </div>
          ) : (
            <span className="text-textMuted">None</span>
          ),
      },
      {
        key: "deliveries",
        header: "Deliveries, 30 days",
        className: "w-[9rem] text-right [&]:text-right",
        render: (row) => <span className="tabular-nums">{row.deliveries30d.toLocaleString()}</span>,
      },
      {
        key: "actions",
        header: "Actions",
        className: "w-[3.5rem] text-right",
        render: (row) => {
          const items: RowMenuItem[] = [];
          if (canEdit) {
            items.push({ key: "mode", label: "Change delivery mode", icon: <Settings2 />, onSelect: () => setEditing(row) });
          }
          items.push(
            {
              key: "riders",
              label: "See their riders",
              icon: <Bike />,
              onSelect: () => navigate(`/delivery/riders?vendor_id=${encodeURIComponent(row.storeId)}`),
            },
            {
              key: "deliveries",
              label: "See their deliveries",
              icon: <ListChecks />,
              onSelect: () => navigate(`/delivery/deliveries?vendor_id=${encodeURIComponent(row.storeId)}`),
            },
            { key: "store", label: "Open the store", icon: <Store />, onSelect: () => navigate(`/stores/full/${row.storeId}`) },
          );
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${row.storeName}`} />
            </div>
          );
        },
      },
    ],
    [canEdit, navigate],
  );

  const tabs = [
    { value: "all" as const, label: "All stores" },
    ...MODES.map((value) => ({ value, label: MODE_META[value].label })),
  ];

  return (
    <div className="space-y-4">
      {!canEdit ? <InlineAlert>{deniedReason("deliveryManageSettings")}</InlineAlert> : null}
      <DirectorySection
        cardTitle="Vendor fleets"
        count={total ?? list.items.length}
        listSummary="How each store gets its orders delivered. Stores choose this themselves; change it here only when they ask."
        cardAction={
          <Button variant="secondary" onClick={() => void list.refresh()} isLoading={list.isLoadingPage && !list.isLoading}>
            Refresh
          </Button>
        }
        tabs={<SegmentedTabs tabs={tabs} value={mode} onChange={setMode} ariaLabel="Delivery mode" />}
        search={
          <SearchInput
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Store name"
            aria-label="Search stores"
          />
        }
        columns={columns}
        data={list.items}
        keyExtractor={(row) => row.storeId}
        onRowClick={canEdit ? (row) => setEditing(row) : undefined}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refresh()}
        emptyTitle={q || mode !== "all" ? "No stores match" : "No stores yet"}
        emptyDescription={
          q || mode !== "all"
            ? "Try another search or delivery mode."
            : "Stores appear here once they are approved and open."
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
      <EditModeDialog
        store={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void list.refresh();
        }}
      />
    </div>
  );
}

export default VendorFleetsPage;

import { Flame, MapPinned, PauseCircle, Pencil, PlayCircle, Power, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { deactivateDeliveryZone, getDeliveryZones, updateDeliveryZone } from "@/api/deliveryAdminApi";
import { ReasonDialog } from "@/components/delivery/DeliveryUi";
import { PayCalculator } from "@/components/delivery/PayCalculator";
import { ZoneFormDialog } from "@/components/delivery/ZoneFormDialog";
import { DirectorySection } from "@/components/directory/DirectorySection";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { RowMenu, type RowMenuItem } from "@/components/ui/RowMenu";
import { Toggle } from "@/components/ui/Toggle";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useToast } from "@/hooks/useToast";
import type { DeliveryZone } from "@/types/delivery";
import { formatMoney } from "@/utils/money";

const PAUSE_REASONS = ["Heavy rain", "Flooded roads", "Roads are closed today", "All our riders are busy"];

export function ZonesPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { can, deniedReason } = useAdminPermissions();
  const canEdit = can("delivery.manage_settings");
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<DeliveryZone | null>(null);
  const [deactivating, setDeactivating] = useState<DeliveryZone | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [pausing, setPausing] = useState<DeliveryZone | null>(null);
  const [pauseError, setPauseError] = useState<string | null>(null);

  const load = useCallback(
    async (background = false) => {
      if (!token) return;
      if (background) setIsRefreshing(true);
      try {
        setZones(await getDeliveryZones(token));
        setError(null);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Couldn't load the zones.");
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const activeZones = zones.filter((zone) => zone.isActive);
  const defaultZone = activeZones.find((zone) => zone.isDefault) ?? null;
  const busyCount = activeZones.filter((zone) => zone.busyActive).length;
  const pausedZones = activeZones.filter((zone) => zone.fastPaused);
  const visible = useMemo(
    () =>
      [...zones]
        .filter((zone) => showInactive || zone.isActive)
        .sort((a, b) => Number(b.isActive) - Number(a.isActive) || Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name)),
    [showInactive, zones],
  );

  /** A quick change from the table, applied on screen first and undone if the API refuses it. */
  const quickUpdate = useCallback(
    async (zone: DeliveryZone, patch: Partial<DeliveryZone>, input: Parameters<typeof updateDeliveryZone>[2], success: string) => {
      if (!token) return;
      const previous = zones;
      setZones((current) =>
        current.map((item) => {
          if (item.id === zone.id) return { ...item, ...patch };
          // Only one default: the old one stops being it straight away.
          if (patch.isDefault && item.isDefault) return { ...item, isDefault: false };
          return item;
        }),
      );
      setBusyIds((current) => new Set(current).add(zone.id));
      try {
        await updateDeliveryZone(token, zone.id, input);
        showToast({ title: success, tone: "success" });
        void load(true);
      } catch (failure) {
        setZones(previous);
        showToast({
          title: "That change wasn't saved",
          description: failure instanceof Error ? failure.message : "Try again.",
          tone: "error",
        });
      } finally {
        setBusyIds((current) => {
          const next = new Set(current);
          next.delete(zone.id);
          return next;
        });
      }
    },
    [load, showToast, token, zones],
  );

  async function confirmPause(reason: string) {
    if (!token || !pausing) return;
    setConfirmLoading(true);
    setPauseError(null);
    try {
      await updateDeliveryZone(token, pausing.id, { fastPaused: true, pauseReason: reason });
      showToast({ title: `Fast deliveries paused in ${pausing.name}`, tone: "success" });
      setPausing(null);
      void load(true);
    } catch (failure) {
      setPauseError(failure instanceof Error ? failure.message : "Fast deliveries weren't paused. Try again.");
    } finally {
      setConfirmLoading(false);
    }
  }

  async function confirmDeactivate() {
    if (!token || !deactivating) return;
    setConfirmLoading(true);
    try {
      await deactivateDeliveryZone(token, deactivating.id);
      showToast({
        title: `${deactivating.name} is switched off`,
        description: "New deliveries no longer use it. Past deliveries keep their pay.",
        tone: "success",
      });
      setDeactivating(null);
      void load(true);
    } catch (failure) {
      showToast({
        title: "The zone wasn't switched off",
        description: failure instanceof Error ? failure.message : "Try again.",
        tone: "error",
      });
    } finally {
      setConfirmLoading(false);
    }
  }

  const columns = useMemo<Array<DirectoryColumn<DeliveryZone>>>(() => {
    const setPaused = (zone: DeliveryZone, paused: boolean) => {
      if (paused) {
        setPauseError(null);
        setPausing(zone);
        return;
      }
      void quickUpdate(
        zone,
        { fastPaused: false, pauseReason: null },
        { fastPaused: false, pauseReason: "" },
        `Fast deliveries are back on in ${zone.name}`,
      );
    };
    const all: Array<DirectoryColumn<DeliveryZone>> = [
      {
        key: "zone",
        header: "Zone",
        className: "min-w-[12rem]",
        render: (zone) => (
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
              <span className="truncate">{zone.name}</span>
              {zone.isDefault ? (
                <span className="rounded-chip border border-line px-1.5 text-[12px] font-normal leading-5 text-ink2">Default</span>
              ) : null}
            </p>
            <p className="truncate text-xs text-textMuted">
              {[zone.city, zone.region].filter(Boolean).join(", ") || "No city"}, {zone.radiusKm} km around the centre
            </p>
          </div>
        ),
      },
      {
        key: "pay",
        header: "Rider pay",
        className: "min-w-[11rem]",
        render: (zone) => (
          <div className="tabular-nums">
            <p className="text-ink">
              {formatMoney(zone.riderBasePay)} + {formatMoney(zone.riderPerKm)}/km
            </p>
            <p className="text-xs text-textMuted">At least {formatMoney(zone.riderMinPay)}</p>
            <p className="text-xs text-textMuted">
              {zone.dayRunsEnabled ? `A day pays at least ${formatMoney(zone.dayMinPay)}` : "No rider days"}
            </p>
          </div>
        ),
      },
      {
        key: "bonus",
        header: "Busy-time bonus",
        className: "min-w-[10rem]",
        render: (zone) =>
          canEdit && zone.isActive ? (
            <span className="inline-flex items-center gap-2.5">
              <Toggle
                checked={zone.busyActive}
                disabled={busyIds.has(zone.id) || zone.busyBonus <= 0}
                label={`Busy-time bonus for ${zone.name}`}
                onChange={(value) =>
                  void quickUpdate(
                    zone,
                    { busyActive: value },
                    { busyActive: value },
                    value ? `Busy-time bonus on in ${zone.name}` : `Busy-time bonus off in ${zone.name}`,
                  )
                }
              />
              <span className="tabular-nums text-ink">
                {zone.busyBonus > 0 ? `+${formatMoney(zone.busyBonus)}` : <span className="text-textMuted">Not set</span>}
              </span>
            </span>
          ) : (
            <span className="tabular-nums text-ink">
              {zone.busyActive ? `On, +${formatMoney(zone.busyBonus)}` : zone.busyBonus > 0 ? `Off (${formatMoney(zone.busyBonus)})` : "Not set"}
            </span>
          ),
      },
      {
        key: "fast",
        header: "Pause fast deliveries",
        className: "min-w-[11rem]",
        render: (zone) => (
          <span className="inline-flex items-center gap-2.5">
            {canEdit && zone.isActive ? (
              <Toggle
                checked={zone.fastPaused}
                disabled={busyIds.has(zone.id)}
                label={`Pause fast deliveries in ${zone.name}`}
                onChange={(value) => setPaused(zone, value)}
              />
            ) : null}
            {zone.fastPaused ? (
              <span className="min-w-0 text-warning-text">Paused{zone.pauseReason ? `: ${zone.pauseReason}` : ""}</span>
            ) : (
              <span className="text-textMuted">Not paused</span>
            )}
          </span>
        ),
      },
      {
        key: "riders",
        header: "Active riders",
        className: "w-[7.5rem] text-right [&]:text-right",
        render: (zone) => <span className="tabular-nums">{zone.activeRiderCount.toLocaleString()}</span>,
      },
      {
        key: "status",
        header: "Status",
        className: "w-[7rem]",
        render: (zone) => <StatePill label={zone.isActive ? "In use" : "Switched off"} tone={zone.isActive ? "success" : "neutral"} />,
      },
      {
        key: "actions",
        header: "Actions",
        className: "w-[3.5rem] text-right",
        render: (zone) => {
          if (!canEdit) return null;
          const items: RowMenuItem[] = [
            {
              key: "edit",
              label: "Edit zone and pay",
              icon: <Pencil />,
              onSelect: () => {
                setEditing(zone);
                setFormOpen(true);
              },
            },
          ];
          if (zone.isActive && !zone.isDefault) {
            items.push({
              key: "default",
              label: "Make this the default",
              icon: <Star />,
              onSelect: () => void quickUpdate(zone, { isDefault: true }, { isDefault: true }, `${zone.name} is now the default zone`),
            });
          }
          if (zone.isActive && zone.busyBonus > 0) {
            items.push({
              key: "busy",
              label: zone.busyActive ? "Turn busy-time bonus off" : "Turn busy-time bonus on",
              icon: <Flame />,
              onSelect: () =>
                void quickUpdate(
                  zone,
                  { busyActive: !zone.busyActive },
                  { busyActive: !zone.busyActive },
                  zone.busyActive ? `Busy-time bonus off in ${zone.name}` : `Busy-time bonus on in ${zone.name}`,
                ),
            });
          }
          if (zone.isActive) {
            items.push({
              key: "pause",
              label: zone.fastPaused ? "Start fast deliveries again" : "Pause fast deliveries",
              icon: zone.fastPaused ? <PlayCircle /> : <PauseCircle />,
              onSelect: () => setPaused(zone, !zone.fastPaused),
            });
          }
          items.push(
            zone.isActive
              ? { key: "off", label: "Switch zone off", icon: <Power />, tone: "danger", onSelect: () => setDeactivating(zone) }
              : {
                  key: "on",
                  label: "Switch zone back on",
                  icon: <Power />,
                  onSelect: () => void quickUpdate(zone, { isActive: true }, { isActive: true }, `${zone.name} is back in use`),
                },
          );
          return (
            <div className="flex justify-end">
              <RowMenu items={items} label={`Actions for ${zone.name}`} />
            </div>
          );
        },
      },
    ];
    return all.filter((column) => canEdit || column.key !== "actions");
  }, [busyIds, canEdit, quickUpdate]);

  const inactiveCount = zones.length - activeZones.length;

  return (
    <div className="space-y-4">
      {!canEdit ? <InlineAlert>{deniedReason("deliveryManageSettings")} You can still look and use the pay calculator.</InlineAlert> : null}
      {!isLoading && !error && !defaultZone ? (
        <InlineAlert tone="warning">
          There is no default zone. A delivery whose pickup is outside every zone gets no rider pay until one is set.
        </InlineAlert>
      ) : null}

      {pausedZones.length > 0 ? (
        <InlineAlert tone="warning">
          Fast deliveries are paused in {pausedZones.map((zone) => zone.name).join(", ")}. Shoppers there can still
          choose day delivery. Switch the pause off when it&apos;s over.
        </InlineAlert>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 min-[1600px]:grid-cols-[minmax(0,1fr)_22rem]">
        <DirectorySection
          cardTitle="Zones"
          count={visible.length}
          listSummary={
            isLoading
              ? undefined
              : `${activeZones.length} in use${defaultZone ? `, ${defaultZone.name} is the default` : ""}${busyCount ? `, busy-time bonus on in ${busyCount}` : ""}.`
          }
          cardAction={
            <>
              <Button variant="secondary" onClick={() => void load(true)} isLoading={isRefreshing}>
                Refresh
              </Button>
              {canEdit ? (
                <Button
                  leftIcon={<MapPinned className="size-4" />}
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  Add a zone
                </Button>
              ) : null}
            </>
          }
          filters={
            inactiveCount > 0 ? (
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[13.5px] text-ink max-sm:min-h-11">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(event) => setShowInactive(event.target.checked)}
                  className="size-4 accent-accent"
                />
                Show {inactiveCount} switched-off zone{inactiveCount === 1 ? "" : "s"}
              </label>
            ) : undefined
          }
          columns={columns}
          data={visible}
          keyExtractor={(zone) => zone.id}
          onRowClick={
            canEdit
              ? (zone) => {
                  setEditing(zone);
                  setFormOpen(true);
                }
              : undefined
          }
          isLoading={isLoading}
          error={error}
          onRetry={() => void load()}
          emptyTitle="No pay zones yet"
          emptyDescription={
            canEdit
              ? "Add a zone for each area you deliver in, and make one the default so every delivery gets rider pay."
              : "Someone with the Manage delivery settings permission needs to add the first zone."
          }
        />

        <PayCalculator />
      </div>

      <ZoneFormDialog
        open={formOpen}
        zone={editing}
        currentDefault={defaultZone}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          void load(true);
        }}
      />

      <ReasonDialog
        open={Boolean(pausing)}
        title={`Pause fast deliveries in ${pausing?.name ?? "this zone"}?`}
        description="Shoppers can't choose fast delivery from stores here until you switch it back on. Fast orders already placed still go out."
        fieldLabel="Why?"
        placeholder="e.g. Heavy rain"
        helper="Shoppers read this at checkout, so keep it short."
        quickReasons={PAUSE_REASONS}
        maxLength={160}
        confirmLabel="Pause fast deliveries"
        isLoading={confirmLoading}
        error={pauseError}
        onClose={() => setPausing(null)}
        onConfirm={(reason) => void confirmPause(reason)}
      />

      <ConfirmDialog
        open={Boolean(deactivating)}
        title={`Switch ${deactivating?.name ?? "this zone"} off?`}
        description={
          deactivating?.isDefault
            ? "This is the default zone. Until you choose another default, deliveries outside every zone get no rider pay. Past deliveries keep their pay."
            : "New deliveries with a pickup here will use another zone, or the default. Past deliveries keep their pay. You can switch it back on."
        }
        confirmLabel="Switch zone off"
        confirmVariant="danger"
        isLoading={confirmLoading}
        onClose={() => setDeactivating(null)}
        onConfirm={() => void confirmDeactivate()}
      />
    </div>
  );
}

export default ZonesPage;

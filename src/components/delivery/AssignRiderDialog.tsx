import clsx from "clsx";
import { Star } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";

import { assignDelivery, getRiderCandidates, getRidersPage } from "@/api/deliveryAdminApi";
import { OnlineState } from "@/components/delivery/DeliveryUi";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { DeliveryFleet, NamedRef, RiderCandidate, RiderListItem } from "@/types/delivery";
import { formatAgo, formatKm, vehicleLabel } from "@/utils/deliveryLabels";

export type AssignTarget = {
  deliveryId: string;
  orderNumber: string;
  fleet: DeliveryFleet;
  store: NamedRef | null;
  currentRiderId?: string | null;
};

/**
 * Best first: free riders in the order the server ranks them (how soon they'd
 * reach the store, whether their vehicle suits, whether they've already said
 * no), then those carrying something, then those offline.
 */
function rankRiders(riders: RiderListItem[], candidates: RiderCandidate[]) {
  const place = new Map(candidates.map((candidate, index) => [candidate.courierId, index]));
  const rank = (rider: RiderListItem) => (rider.isOnline ? (rider.activeDeliveryId ? 1 : 0) : 2);
  const order = (rider: RiderListItem) => place.get(rider.courierId) ?? Number.MAX_SAFE_INTEGER;
  return [...riders].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      order(a) - order(b) ||
      b.totalDeliveries - a.totalDeliveries ||
      a.fullName.localeCompare(b.fullName),
  );
}

function RiderFit({ candidate }: { candidate: RiderCandidate | undefined }) {
  if (!candidate) return null;
  return (
    <>
      {candidate.minutesAway !== null ? (
        <span className="tabular-nums text-ink2">
          {candidate.minutesAway} min from the store
          {candidate.distanceKm !== null ? `, ${formatKm(candidate.distanceKm)}` : ""}
        </span>
      ) : (
        <span>Position unknown</span>
      )}
      {candidate.declined ? <span className="text-warning-text">Turned it down or was taken off</span> : null}
      {!candidate.suited ? <span className="text-warning-text">Far for their vehicle</span> : null}
    </>
  );
}

type Group = { key: string; title: string; description: string; riders: RiderListItem[] };

/**
 * Pick a rider for a delivery.
 *
 * Only riders the API would accept are listed: active (never suspended), and
 * for fleets, the store's own riders plus the ODOS pool — a rider who belongs
 * to another store can never take this store's order, so they are not offered.
 * The API re-checks all of it; a refusal is shown in the dialog, not lost in a
 * toast.
 */
export function AssignRiderDialog({
  target,
  onClose,
  onAssigned,
}: {
  target: AssignTarget | null;
  onClose: () => void;
  onAssigned: (riderName: string) => void;
}) {
  const { token } = useAdminAuth();
  const noteId = useId();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [storeRiders, setStoreRiders] = useState<RiderListItem[]>([]);
  const [odosRiders, setOdosRiders] = useState<RiderListItem[]>([]);
  const [candidates, setCandidates] = useState<RiderCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const open = Boolean(target);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setDebounced("");
    setSelectedId(null);
    setNote("");
    setSaveError(null);
  }, [open, target?.deliveryId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const storeId = target?.store?.id ?? null;

  useEffect(() => {
    if (!open || !token) return;
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    const page = { limit: 50, offset: 0 };
    Promise.all([
      storeId
        ? getRidersPage(token, { fleet: "vendor", vendorId: storeId, status: "active", q: debounced }, page)
        : Promise.resolve({ items: [] as RiderListItem[] }),
      getRidersPage(token, { fleet: "odos", status: "active", q: debounced }, page),
    ])
      .then(([store, odos]) => {
        if (cancelled) return;
        // Belt and braces: never offer a suspended rider or another store's rider.
        setStoreRiders(store.items.filter((rider) => rider.status === "active" && rider.vendor?.id === storeId));
        setOdosRiders(odos.items.filter((rider) => rider.status === "active" && rider.fleet === "odos"));
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Couldn't load riders.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, token, storeId, debounced, reloadKey]);

  // The list still works without the ranking, so a failure here only loses the order.
  useEffect(() => {
    if (!token || !target) return;
    let cancelled = false;
    setCandidates([]);
    getRiderCandidates(token, target.deliveryId)
      .then((items) => !cancelled && setCandidates(items))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [token, target, reloadKey]);

  const groups = useMemo<Group[]>(() => {
    const list: Group[] = [];
    if (storeId) {
      list.push({
        key: "store",
        title: `${target?.store?.name ?? "This store"}'s riders`,
        description: "Riders this store signed up. They only carry this store's orders.",
        riders: rankRiders(storeRiders, candidates),
      });
    }
    list.push({
      key: "odos",
      title: "ODOS riders",
      description: "Riders in the ODOS pool.",
      riders: rankRiders(odosRiders, candidates),
    });
    // The fleet the delivery was meant for goes first.
    return target?.fleet === "odos" ? list.reverse() : list;
  }, [candidates, odosRiders, storeId, storeRiders, target?.fleet, target?.store?.name]);

  const allRiders = useMemo(() => [...storeRiders, ...odosRiders], [odosRiders, storeRiders]);
  const selected = allRiders.find((rider) => rider.courierId === selectedId) ?? null;
  const total = allRiders.length;

  async function handleAssign() {
    if (!token || !target || !selected) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await assignDelivery(token, target.deliveryId, { courierId: selected.courierId, note });
      onAssigned(selected.fullName);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "The rider couldn't be assigned. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      size="lg"
      title={target?.currentRiderId ? "Assign a different rider" : "Assign a rider"}
      description={
        target
          ? `Order ${target.orderNumber}${target.store ? ` from ${target.store.name}` : ""}. Any open offer closes and the rider is told straight away.`
          : undefined
      }
      onClose={isSaving ? () => undefined : onClose}
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-[13px] text-textMuted" aria-live="polite">
            {selected ? `Selected: ${selected.fullName}` : "Choose a rider from the list."}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={() => void handleAssign()} disabled={!selected} isLoading={isSaving}>
              {selected ? `Assign ${selected.fullName.split(" ")[0]}` : "Assign rider"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search riders by name, phone or plate"
          aria-label="Search riders"
        />

        {loadError ? (
          <InlineAlert tone="danger">
            {loadError}{" "}
            <button type="button" className="font-medium underline" onClick={() => setReloadKey((key) => key + 1)}>
              Try again
            </button>
          </InlineAlert>
        ) : null}

        {isLoading && total === 0 ? (
          <div role="status" aria-label="Loading riders" className="space-y-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-14 animate-pulse rounded-control bg-navHover" />
            ))}
          </div>
        ) : !loadError && total === 0 ? (
          <div className="rounded-card border border-line px-4 py-8 text-center">
            <p className="font-display text-base font-semibold text-ink">
              {debounced ? "No rider matches that search" : "No active riders can take this"}
            </p>
            <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-textMuted">
              {debounced
                ? "Check the spelling, or search by phone number or plate."
                : "Approve a rider application, reinstate a suspended rider, or leave it on offer and riders will see it as they come online."}
            </p>
          </div>
        ) : (
          <div
            role="radiogroup"
            aria-label="Riders"
            className={clsx("space-y-5", isLoading && "opacity-60")}
            aria-busy={isLoading}
          >
            {groups.map((group) =>
              group.riders.length === 0 && group.key === "store" && !debounced ? (
                <div key={group.key}>
                  <p className="text-[13.5px] font-medium text-ink">{group.title}</p>
                  <p className="mt-0.5 text-[13px] text-textMuted">This store has no active riders of its own.</p>
                </div>
              ) : group.riders.length === 0 ? null : (
                <fieldset key={group.key} className="min-w-0">
                  <legend className="text-[13.5px] font-medium text-ink">
                    {group.title}
                    <span className="ml-2 font-normal tabular-nums text-textMuted">{group.riders.length}</span>
                  </legend>
                  <p className="mb-2 mt-0.5 text-[13px] text-textMuted">{group.description}</p>
                  <ul className="divide-y divide-lineSoft overflow-hidden rounded-card border border-line">
                    {group.riders.map((rider) => {
                      const checked = rider.courierId === selectedId;
                      const candidate = candidates.find((item) => item.courierId === rider.courierId);
                      const isCurrent = rider.courierId === target?.currentRiderId;
                      return (
                        <li key={rider.courierId}>
                          <label
                            className={clsx(
                              "flex min-h-14 cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors",
                              checked ? "bg-accentSoft/60" : "hover:bg-surfaceMuted",
                              isCurrent && "cursor-not-allowed opacity-60",
                            )}
                          >
                            <input
                              type="radio"
                              name="assign-rider"
                              value={rider.courierId}
                              checked={checked}
                              disabled={isCurrent}
                              onChange={() => setSelectedId(rider.courierId)}
                              className="mt-1 size-4 shrink-0 accent-accent"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                <span className="min-w-0 truncate text-[14px] font-medium text-ink">
                                  {rider.fullName}
                                  {isCurrent ? <span className="font-normal text-textMuted"> (has it now)</span> : null}
                                  {candidate?.recommended ? (
                                    <span className="ml-2 rounded-full bg-success-bg px-2 py-0.5 text-[12px] font-medium text-success-text">
                                      Best choice
                                    </span>
                                  ) : null}
                                </span>
                                <OnlineState isOnline={rider.isOnline} />
                              </span>
                              <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-textMuted">
                                <RiderFit candidate={candidate} />
                                <span>
                                  {vehicleLabel(rider.vehicleType)}
                                  {rider.plateNumber ? `, ${rider.plateNumber}` : ""}
                                </span>
                                <span className="tabular-nums">{rider.totalDeliveries} deliveries</span>
                                {rider.rating !== null ? (
                                  <span className="inline-flex items-center gap-1 tabular-nums">
                                    <Star className="size-3" aria-hidden />
                                    {rider.rating.toFixed(1)}
                                    <span className="sr-only"> rating</span>
                                  </span>
                                ) : null}
                                {rider.activeDeliveryId ? (
                                  <span className="text-warning-text">Already carrying a delivery</span>
                                ) : null}
                                {!rider.isOnline && rider.locationUpdatedAt ? <span>Last seen {formatAgo(rider.locationUpdatedAt).toLowerCase()}</span> : null}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              ),
            )}
            {target?.fleet === "vendor" || storeId ? (
              <p className="text-[12.5px] text-textMuted">
                Riders who belong to other stores can't carry this order, so they aren't listed. Suspended riders are hidden.
              </p>
            ) : null}
          </div>
        )}

        {selected && !selected.isOnline ? (
          <InlineAlert tone="warning">
            {selected.fullName} is offline. They'll get a notification, but may not see it until they open the app.
          </InlineAlert>
        ) : null}
        {selected?.activeDeliveryId ? (
          <InlineAlert tone="warning">
            {selected.fullName} is already carrying another delivery. Make sure they can take a second one before you assign it.
          </InlineAlert>
        ) : null}

        <FormField label="Note for the record" htmlFor={noteId} optional helper="Saved on the delivery's timeline.">
          <input
            id={noteId}
            className="app-input"
            maxLength={255}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Customer called, asked for it today"
          />
        </FormField>

        {saveError ? <InlineAlert tone="danger">{saveError}</InlineAlert> : null}
      </div>
    </Modal>
  );
}

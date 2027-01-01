import { useEffect, useState } from "react";

import { getRidersPage, sendRescue } from "@/api/deliveryAdminApi";
import { RiderOption } from "@/components/delivery/RiderOption";
import { Button } from "@/components/ui/Button";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { RiderAlert, RiderListItem } from "@/types/delivery";

const RADIANS = Math.PI / 180;

/** Straight-line kilometres from the rider who stopped. Null without both positions. */
function kmAway(alert: RiderAlert | null, rider: RiderListItem): number | null {
  if (alert?.latitude == null || alert.longitude == null || rider.currentLatitude === null || rider.currentLongitude === null) return null;
  const north = (rider.currentLatitude - alert.latitude) * RADIANS;
  const east = (rider.currentLongitude - alert.longitude) * RADIANS * Math.cos(alert.latitude * RADIANS);
  return 6371 * Math.hypot(north, east);
}

/** Choose an online ODOS rider to take over from one who broke down. */
export function SendRescueDialog({
  alert,
  onClose,
  onSent,
}: {
  alert: RiderAlert | null;
  onClose: () => void;
  onSent: (riderName: string) => void;
}) {
  const { token } = useAdminAuth();
  const alertId = alert?.id ?? null;
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [riders, setRiders] = useState<RiderListItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!alertId) return;
    setQuery("");
    setDebounced("");
    setRiders(null);
    setSelectedId(null);
    setSaveError(null);
  }, [alertId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!alertId || !token) return;
    let cancelled = false;
    getRidersPage(token, { fleet: "odos", status: "active", online: "true", q: debounced }, { limit: 50, offset: 0 })
      .then((page) => {
        if (cancelled) return;
        setRiders(page.items);
        setLoadError(null);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Couldn't load riders.");
      });
    return () => {
      cancelled = true;
    };
  }, [alertId, debounced, reloadKey, token]);

  // Free riders first, since the API refuses anyone already carrying something, then the nearest.
  const choices = (riders ?? [])
    .filter((rider) => rider.courierId !== alert?.rider.courierId)
    .map((rider) => ({ rider, away: kmAway(alert, rider) }))
    .sort(
      (a, b) =>
        Number(Boolean(a.rider.activeDeliveryId)) - Number(Boolean(b.rider.activeDeliveryId)) ||
        (a.away ?? Infinity) - (b.away ?? Infinity) ||
        0,
    );
  const selected = choices.find(({ rider }) => rider.courierId === selectedId)?.rider ?? null;

  async function send() {
    if (!token || !alert || !selected) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await sendRescue(token, alert.id, selected.courierId);
      onSent(selected.fullName);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "The rider couldn't be sent. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(alert)}
      size="lg"
      title={alert?.rescuer ? "Send a different rider" : "Send another rider"}
      description={
        alert
          ? `They ride to ${alert.rider.fullName}, type the code ${alert.rider.fullName} reads out, and take over every package on board.`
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
            <Button onClick={() => void send()} disabled={!selected} isLoading={isSaving}>
              {selected ? `Send ${selected.fullName.split(" ")[0]}` : "Send rider"}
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
        ) : riders === null ? (
          <div role="status" aria-label="Loading riders" className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="h-14 animate-pulse rounded-control bg-navHover" />
            ))}
          </div>
        ) : choices.length === 0 ? (
          <div className="rounded-card border border-line px-4 py-8 text-center">
            <p className="font-display text-base font-semibold text-ink">
              {debounced ? "No online rider matches that search" : "No other ODOS rider is online"}
            </p>
            <p className="mx-auto mt-1 max-w-[46ch] text-[13.5px] text-textMuted">
              {debounced
                ? "Check the spelling, or search by phone number or plate."
                : "Call a rider, ask them to go online, then open this list again."}
            </p>
          </div>
        ) : (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-[13.5px] font-medium text-ink">
              ODOS riders online
              <span className="ml-2 font-normal tabular-nums text-textMuted">{choices.length}</span>
            </legend>
            <ul className="divide-y divide-lineSoft overflow-hidden rounded-card border border-line">
              {choices.map(({ rider, away }) => {
                const isRescuer = rider.courierId === alert?.rescuer?.courierId;
                return (
                  <RiderOption
                    key={rider.courierId}
                    rider={rider}
                    checked={rider.courierId === selectedId}
                    disabled={isRescuer || Boolean(rider.activeDeliveryId)}
                    details={away === null ? null : <span className="font-medium tabular-nums text-ink">{away.toFixed(1)} km away</span>}
                    disabledNote={isRescuer ? "on the way now" : undefined}
                    onSelect={() => setSelectedId(rider.courierId)}
                  />
                );
              })}
            </ul>
          </fieldset>
        )}
        {saveError ? <InlineAlert tone="danger">{saveError}</InlineAlert> : null}
      </div>
    </Modal>
  );
}

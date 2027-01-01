import clsx from "clsx";
import { Siren, Wrench } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { closeRiderAlert } from "@/api/deliveryAdminApi";
import { CallLink, LINK_BUTTON, MapLink } from "@/components/delivery/DeliveryUi";
import { SendRescueDialog } from "@/components/delivery/SendRescueDialog";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useToast } from "@/hooks/useToast";
import type { RiderAlert } from "@/types/delivery";
import { formatAgo } from "@/utils/deliveryLabels";
import { formatDateTime } from "@/utils/format";

function AlertCard({
  alert,
  canAct,
  onSend,
  onClose,
}: {
  alert: RiderAlert;
  canAct: boolean;
  onSend: () => void;
  onClose: () => void;
}) {
  const isDanger = alert.kind === "danger";
  const Icon = isDanger ? Siren : Wrench;
  return (
    <li
      className={clsx(
        "overflow-hidden rounded-card border bg-surface",
        isDanger ? "border-2 border-danger" : "border-warning/40",
      )}
    >
      <div
        role="alert"
        className={clsx(
          "flex items-center gap-2.5 px-4 py-2.5",
          isDanger ? "bg-danger text-white" : "bg-warning-soft text-warning-text",
        )}
      >
        <Icon className="size-5 shrink-0" aria-hidden />
        <h3 className="min-w-0 font-display text-base font-semibold leading-6 [overflow-wrap:anywhere]">
          {isDanger ? `Danger: ${alert.rider.fullName} needs help now` : `${alert.rider.fullName} broke down`}
        </h3>
      </div>
      <div className="space-y-3 px-4 py-3.5">
        <p className="text-[13.5px] text-ink">
          {isDanger ? "They pressed the danger button. Call them now." : "They have packages on board and can't go on."}{" "}
          <span className="text-textMuted">
            <time dateTime={alert.createdAt} title={formatDateTime(alert.createdAt)}>
              {formatAgo(alert.createdAt)}
            </time>
          </span>
        </p>
        {alert.note ? (
          <p className="border-l-2 border-line pl-3 text-[13.5px] text-ink [overflow-wrap:anywhere]">{alert.note}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {alert.rider.phoneNumber ? (
            <CallLink
              phone={alert.rider.phoneNumber}
              className={
                isDanger
                  ? "inline-flex min-h-11 items-center gap-2 rounded-control bg-danger px-4 text-[15px] font-semibold text-white hover:bg-danger-text"
                  : LINK_BUTTON
              }
            />
          ) : (
            <span className="text-[13.5px] text-danger-text">No phone number on file</span>
          )}
          <MapLink latitude={alert.latitude} longitude={alert.longitude} label="Open on the map" className={LINK_BUTTON} />
          <Link to={`/delivery/riders/${alert.rider.courierId}`} className={LINK_BUTTON}>
            Rider profile
          </Link>
          {alert.deliveryId ? (
            <Link to={`/delivery/deliveries/${alert.deliveryId}`} className={LINK_BUTTON}>
              What they carry
            </Link>
          ) : null}
        </div>
        {alert.latitude === null || alert.longitude === null ? (
          <p className="text-[13px] text-textMuted">Their phone didn&apos;t send a position.</p>
        ) : null}

        {alert.rescuer ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surfaceMuted px-3.5 py-2.5 text-[13.5px]">
            <p className="min-w-0 flex-1 basis-[12rem] text-ink">
              <span className="font-medium">{alert.rescuer.fullName}</span> is on the way to take over.
            </p>
            {alert.rescuer.phoneNumber ? <CallLink phone={alert.rescuer.phoneNumber} /> : null}
          </div>
        ) : null}

        {canAct ? (
          <div className="flex flex-wrap gap-2 border-t border-lineSoft pt-3">
            {isDanger ? null : (
              <Button variant={alert.rescuer ? "secondary" : "primary"} onClick={onSend}>
                {alert.rescuer ? "Send a different rider" : "Send another rider"}
              </Button>
            )}
            <Button variant="secondary" onClick={onClose}>
              Dealt with
            </Button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Every rider who needs help right now, danger first, with what staff can do
 * about it. Shows nothing while nobody does.
 */
export function OpenRiderAlerts({
  alerts,
  error,
  onChanged,
}: {
  alerts: RiderAlert[] | null;
  error: string | null;
  onChanged: () => Promise<void>;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { allows, deniedReason } = useAdminPermissions();
  const canAct = allows("deliveryHandleAlerts");
  const [sendingFor, setSendingFor] = useState<RiderAlert | null>(null);
  const [closing, setClosing] = useState<RiderAlert | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const open = alerts?.filter((alert) => alert.isOpen) ?? [];

  async function confirmClose() {
    if (!token || !closing) return;
    setIsClosing(true);
    setCloseError(null);
    try {
      await closeRiderAlert(token, closing.id);
      showToast({ title: "Alert closed", description: `${closing.rider.fullName}'s alert is dealt with.`, tone: "success" });
      setClosing(null);
      await onChanged();
    } catch (failure) {
      setCloseError(failure instanceof Error ? failure.message : "The alert wasn't closed. Try again.");
    } finally {
      setIsClosing(false);
    }
  }

  return (
    <>
      {error ? (
        <InlineAlert tone="danger">
          Rider alerts didn&apos;t load, so a rider may need help without showing here. {error}{" "}
          <button type="button" className="font-medium underline" onClick={() => void onChanged()}>
            Try again
          </button>
        </InlineAlert>
      ) : null}

      {open.length > 0 ? (
        <section aria-label="Riders who need help" className="space-y-3">
          <ul className="space-y-3">
            {open.map((alert) => (
              <AlertCard
                key={alert.id}
                alert={alert}
                canAct={canAct}
                onSend={() => setSendingFor(alert)}
                onClose={() => {
                  setCloseError(null);
                  setClosing(alert);
                }}
              />
            ))}
          </ul>
          {canAct ? null : <InlineAlert>{deniedReason("deliveryHandleAlerts")}</InlineAlert>}
        </section>
      ) : null}

      <SendRescueDialog
        alert={sendingFor}
        onClose={() => setSendingFor(null)}
        onSent={(name) => {
          setSendingFor(null);
          showToast({ title: `${name} is on the way`, description: "Both riders have been told.", tone: "success" });
          void onChanged();
        }}
      />

      <ConfirmDialog
        open={Boolean(closing)}
        title={`Is ${closing?.rider.fullName ?? "the rider"}'s alert dealt with?`}
        description={
          closing?.kind === "danger"
            ? "Close it only once you know they are safe. It can't be opened again."
            : closing?.rescuer
              ? `This closes by itself when ${closing.rescuer.fullName} has the packages. If you close it now, they can't take them over.`
              : "Close it only if they can carry on, or the packages are sorted out. It can't be opened again."
        }
        confirmLabel="Dealt with"
        isLoading={isClosing}
        onClose={() => {
          if (!isClosing) setClosing(null);
        }}
        onConfirm={() => void confirmClose()}
        extraContent={closeError ? <InlineAlert tone="danger">{closeError}</InlineAlert> : null}
      />
    </>
  );
}

import { ExternalLink, Phone, UserMinus, UserPlus, XCircle } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { cancelDelivery, getDelivery, unassignDelivery } from "@/api/deliveryAdminApi";
import { AdminDetailHeader, AdminPageSkeleton, HeaderActionButton } from "@/components/admin/AdminShell";
import { AssignRiderDialog, type AssignTarget } from "@/components/delivery/AssignRiderDialog";
import {
  DeliveryAccessNotice,
  DeliveryRail,
  DeliveryStatusPill,
  FleetTag,
  MoneyValue,
  ReasonDialog,
  minimumTopUp,
} from "@/components/delivery/DeliveryUi";
import { DirectoryTable, type DirectoryColumn } from "@/components/directory/DirectoryTable";
import { StatePill } from "@/components/directory/StatePill";
import { DetailField, DetailFields } from "@/components/ui/DetailList";
import { ErrorState } from "@/components/ui/ErrorState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePolling } from "@/hooks/usePolling";
import { useRecordDetail } from "@/hooks/useRecordDetail";
import { useToast } from "@/hooks/useToast";
import type { DeliveryDetail, DeliveryOfferEntry } from "@/types/delivery";
import {
  FLEET_LABELS,
  actorLabel,
  deliveryEventLabel,
  deliveryStatusHint,
  formatKm,
  offerClosedReasonLabel,
  offerStatusMeta,
} from "@/utils/deliveryLabels";
import { formatDateTime } from "@/utils/format";
import { formatMoney } from "@/utils/money";

const CLOSED_STATUSES = new Set(["delivered", "cancelled", "returned"]);

const UNASSIGN_REASONS = [
  "Rider isn't moving",
  "Rider can't be reached",
  "Rider asked to hand it back",
  "Sending a closer rider",
];

const CANCEL_REASONS = [
  "The order was cancelled",
  "The store can't fulfil it",
  "Customer will collect it",
  "Duplicate delivery",
];

function mapsUrl(latitude: number | null, longitude: number | null) {
  if (latitude === null || longitude === null) return null;
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

function MapLink({ latitude, longitude, label }: { latitude: number | null; longitude: number | null; label: string }) {
  const href = mapsUrl(latitude, longitude);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-ink2 underline-offset-2 hover:text-ink hover:underline max-sm:min-h-11"
    >
      <ExternalLink className="size-3.5" aria-hidden />
      {label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function Stop({ title, name, address, children }: { title: string; name?: ReactNode; address: ReactNode; children?: ReactNode }) {
  return (
    <div className="relative min-w-0 pl-6">
      <span className="absolute left-0 top-1.5 size-2.5 rounded-full border-2 border-ink2 bg-surface" aria-hidden />
      <p className="text-[13px] text-textMuted">{title}</p>
      {name ? <p className="mt-0.5 font-medium text-ink">{name}</p> : null}
      <div className="mt-0.5 text-[13.5px] text-ink">{address}</div>
      {children}
    </div>
  );
}

function PayRow({ label, value, strong = false }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2 ${strong ? "border-t border-line font-semibold" : ""}`}>
      <dt className={strong ? "text-ink" : "text-textMuted"}>{label}</dt>
      <dd className="tabular-nums text-ink">{value}</dd>
    </div>
  );
}

export function DeliveryDetailPage() {
  const { deliveryId = "" } = useParams();
  const navigate = useNavigate();
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { can, deniedReason } = useAdminPermissions();
  const canView = can("delivery.view");
  const canAssign = can("delivery.assign");
  const canSeeCustomer = can("delivery.view_proof") || can("orders.view_customer_details");

  const { record: delivery, isLoading, isRefreshing, error, reload } = useRecordDetail<DeliveryDetail>({
    id: deliveryId,
    loadDetail: getDelivery,
    enabled: canView,
  });

  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);
  const [dialog, setDialog] = useState<"unassign" | "cancel" | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // A live delivery keeps itself current; a finished one doesn't need to.
  usePolling(() => void reload(true), 20_000, Boolean(delivery && !CLOSED_STATUSES.has(delivery.status)));

  const events = useMemo(
    () =>
      [...(delivery?.events ?? [])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [delivery?.events],
  );

  const offerColumns = useMemo<Array<DirectoryColumn<DeliveryOfferEntry>>>(
    () => [
      {
        key: "pool",
        header: "Offered to",
        render: (offer) => (
          <span className="text-ink">
            {offer.vendorId ? `${delivery?.store?.name ?? "The store"}'s riders` : "ODOS riders"}
          </span>
        ),
      },
      {
        key: "status",
        header: "Outcome",
        render: (offer) => {
          const meta = offerStatusMeta(offer.status);
          const reason = offerClosedReasonLabel(offer.closedReason);
          return (
            <div>
              <StatePill label={meta.label} tone={meta.tone} />
              {reason ? <p className="mt-0.5 text-xs text-textMuted">{reason}</p> : null}
            </div>
          );
        },
      },
      {
        key: "opened",
        header: "Opened",
        className: "whitespace-nowrap",
        render: (offer) => <span className="tabular-nums">{formatDateTime(offer.createdAt)}</span>,
      },
      {
        key: "deadline",
        header: "Claim by",
        className: "whitespace-nowrap",
        render: (offer) => <span className="tabular-nums">{offer.slaDeadline ? formatDateTime(offer.slaDeadline) : "—"}</span>,
      },
      {
        key: "claimed",
        header: "Claimed",
        className: "whitespace-nowrap",
        render: (offer) => <span className="tabular-nums">{offer.claimedAt ? formatDateTime(offer.claimedAt) : "—"}</span>,
      },
    ],
    [delivery?.store?.name],
  );

  if (!canView) {
    return <DeliveryAccessNotice reason={deniedReason("deliveryView") ?? "You need the View deliveries permission."} />;
  }
  if (isLoading) return <AdminPageSkeleton blocks={3} />;
  if (error || !delivery) {
    return <ErrorState description={error ?? "This delivery couldn't be found."} onRetry={() => void reload()} />;
  }

  const allows = (action: "assign" | "unassign" | "cancel") => canAssign && delivery.allowedActions.includes(action);
  const awaiting = delivery.status === "pending_assignment" || delivery.status === "offered";
  const anyAction = delivery.allowedActions.length > 0;
  const breakdown = delivery.riderPayBreakdown;
  const distanceKm = breakdown?.distanceKm ?? delivery.distanceKm;

  const openAssign = () =>
    setAssignTarget({
      deliveryId: delivery.id,
      orderNumber: delivery.orderNumber,
      fleet: delivery.fleet,
      store: delivery.store,
      currentRiderId: delivery.rider?.courierId ?? null,
    });

  async function runReasonAction(kind: "unassign" | "cancel", reason: string) {
    if (!token || !delivery) return;
    setActionLoading(true);
    setActionError(null);
    try {
      if (kind === "unassign") {
        await unassignDelivery(token, delivery.id, reason);
        showToast({
          title: "Rider taken off",
          description: "The delivery is back on offer to riders.",
          tone: "success",
        });
      } else {
        await cancelDelivery(token, delivery.id, reason);
        showToast({ title: "Delivery cancelled", description: `Order ${delivery.orderNumber} won't be delivered by a rider.`, tone: "success" });
      }
      setDialog(null);
      await reload(true);
    } catch (actionFailure) {
      setActionError(actionFailure instanceof Error ? actionFailure.message : "That didn't work. Try again.");
    } finally {
      setActionLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <AdminDetailHeader
        eyebrow="Delivery"
        title={`Order ${delivery.orderNumber}`}
        description={`${delivery.store?.name ?? "Unknown store"}, created ${formatDateTime(delivery.createdAt)}`}
        backRoute="/delivery/deliveries"
        backLabel="Deliveries"
        onRefresh={() => void reload(true)}
        refreshing={isRefreshing}
        actions={
          <>
            <HeaderActionButton
              variant="secondary"
              leftIcon={<ExternalLink className="size-4" />}
              onClick={() => navigate(`/orders/full/${delivery.orderId}`)}
            >
              Open the order
            </HeaderActionButton>
            {allows("unassign") ? (
              <HeaderActionButton
                variant="secondary"
                leftIcon={<UserMinus className="size-4" />}
                onClick={() => {
                  setActionError(null);
                  setDialog("unassign");
                }}
              >
                Take rider off
              </HeaderActionButton>
            ) : null}
            {allows("cancel") ? (
              <HeaderActionButton
                variant="danger"
                leftIcon={<XCircle className="size-4" />}
                onClick={() => {
                  setActionError(null);
                  setDialog("cancel");
                }}
              >
                Cancel delivery
              </HeaderActionButton>
            ) : null}
            {allows("assign") ? (
              <HeaderActionButton
                variant={awaiting ? "primary" : "secondary"}
                leftIcon={<UserPlus className="size-4" />}
                onClick={openAssign}
              >
                {delivery.rider ? "Assign a different rider" : "Assign a rider"}
              </HeaderActionButton>
            ) : null}
          </>
        }
      />

      {anyAction && !canAssign ? <InlineAlert>{deniedReason("deliveryAssign")}</InlineAlert> : null}

      <section className="rounded-card border border-line bg-surface px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[15px]">
              <DeliveryStatusPill status={delivery.status} isLate={delivery.isLate} />
            </div>
            <p className="mt-1 text-[13.5px] text-textMuted">{deliveryStatusHint(delivery.status)}</p>
          </div>
          <FleetTag fleet={delivery.fleet} />
        </div>
        <div className="mt-4">
          <DeliveryRail status={delivery.status} />
        </div>
        {delivery.isLate ? (
          <InlineAlert tone="warning" className="mt-4">
            This delivery is running late.{" "}
            {delivery.rider
              ? `Call ${delivery.rider.fullName} to check where they are.`
              : "Nobody has claimed it. Assign a rider or check the store has marked it ready."}
          </InlineAlert>
        ) : null}
        {delivery.failureReason || delivery.failureNote ? (
          <InlineAlert tone="danger" className="mt-4">
            <span className="font-medium">{delivery.failureReason ?? "Delivery problem"}</span>
            {delivery.failureNote ? <span>. {delivery.failureNote}</span> : null}
          </InlineAlert>
        ) : null}
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          <SectionCard title="Route" description={distanceKm === null || distanceKm === undefined ? "Distance unknown: the drop-off has no map pin" : `${formatKm(distanceKm)} by road, estimated`}>
            <div className="relative space-y-5 before:absolute before:bottom-6 before:left-[4px] before:top-4 before:w-px before:bg-line">
              <Stop
                title="Pick up from"
                name={delivery.pickupName ?? delivery.store?.name}
                address={delivery.pickupAddress ?? <span className="text-textMuted">No address on file</span>}
              >
                <MapLink latitude={delivery.pickupLatitude} longitude={delivery.pickupLongitude} label="Open pickup in Maps" />
              </Stop>
              <Stop
                title="Deliver to"
                name={delivery.dropoffArea}
                address={
                  delivery.dropoffAddress ? (
                    delivery.dropoffAddress
                  ) : (
                    <span className="text-textMuted">
                      {canSeeCustomer
                        ? "No street address on file."
                        : "Full address hidden. It needs the View delivery proof or View customer details permission."}
                    </span>
                  )
                }
              >
                {delivery.dropoffAddress ? (
                  <MapLink latitude={delivery.dropoffLatitude} longitude={delivery.dropoffLongitude} label="Open drop-off in Maps" />
                ) : null}
              </Stop>
            </div>
          </SectionCard>

          <SectionCard
            title="Timeline"
            description={events.length ? "Newest first. Every change, who made it and why." : undefined}
          >
            {events.length === 0 ? (
              <p className="text-[13.5px] text-textMuted">Nothing has happened to this delivery yet.</p>
            ) : (
              <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[4px] before:top-2 before:w-px before:bg-line">
                {events.map((event, index) => {
                  const who = [actorLabel(event.actorRole), event.actorName].filter(Boolean).join(", ");
                  return (
                    <li key={event.id} className="relative pl-6">
                      <span
                        className={`absolute left-0 top-1.5 size-2.5 rounded-full ${index === 0 ? "bg-ink" : "border-2 border-lineStrong bg-surface"}`}
                        aria-hidden
                      />
                      <p className="text-[13.5px] font-medium text-ink">{deliveryEventLabel(event.kind)}</p>
                      <p className="text-[12.5px] text-textMuted">
                        <time dateTime={event.createdAt}>{event.createdAt ? formatDateTime(event.createdAt) : "Time unknown"}</time>
                        {who ? `, ${who}` : ""}
                      </p>
                      {event.note ? <p className="mt-1 text-[13px] text-ink2">{event.note}</p> : null}
                    </li>
                  );
                })}
              </ol>
            )}
          </SectionCard>

          <SectionCard
            title="Offers"
            description="Each time this delivery was put in front of riders, and what happened."
            bodyClassName="p-0"
          >
            <DirectoryTable
              columns={offerColumns}
              data={delivery.offers}
              keyExtractor={(offer) => offer.id}
              emptyState={
                <p className="px-4 py-6 text-[13.5px] text-textMuted">
                  This delivery hasn't been offered to riders. It was assigned directly, or the store delivers its own orders.
                </p>
              }
            />
          </SectionCard>
        </div>

        <div className="min-w-0 space-y-4">
          <SectionCard title="Rider">
            {delivery.rider ? (
              <div className="space-y-2">
                <Link
                  to={`/delivery/riders/${delivery.rider.courierId}`}
                  className="font-medium text-ink underline-offset-2 hover:underline"
                >
                  {delivery.rider.fullName}
                </Link>
                <p className="text-[13px] text-textMuted">{FLEET_LABELS[delivery.fleet]}</p>
                {delivery.rider.phoneNumber ? (
                  <a
                    href={`tel:${delivery.rider.phoneNumber}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-lineStrong px-3 text-[13.5px] font-medium text-ink hover:bg-surfaceMuted max-sm:min-h-11"
                  >
                    <Phone className="size-3.5" aria-hidden />
                    Call {delivery.rider.phoneNumber}
                  </a>
                ) : null}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[13.5px] text-textMuted">
                  {awaiting ? "No rider has this yet." : "No rider is attached to this delivery."}
                </p>
                {allows("assign") ? (
                  <button
                    type="button"
                    onClick={openAssign}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-lineStrong px-3 text-[13.5px] font-medium text-ink hover:bg-surfaceMuted max-sm:min-h-11"
                  >
                    <UserPlus className="size-3.5" aria-hidden />
                    Assign a rider
                  </button>
                ) : null}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Rider pay"
            description="Worked out when the delivery was created. Later zone changes don't alter it."
          >
            {delivery.riderPayAmount === null ? (
              <InlineAlert tone="warning">
                No pay was set. The pickup isn't inside any active zone and there is no default zone. Add one in Zones
                &amp; pricing.
              </InlineAlert>
            ) : (
              <dl className="text-[13.5px]">
                {breakdown ? (
                  <>
                    <PayRow label="Base pay" value={<MoneyValue value={breakdown.base} />} />
                    <PayRow
                      label={`Distance${breakdown.distanceKm !== null ? `, ${formatKm(breakdown.distanceKm)}` : ""}`}
                      value={<MoneyValue value={breakdown.distance} />}
                    />
                    {minimumTopUp(breakdown, delivery.riderPayAmount) ? (
                      <PayRow
                        label="Topped up to the zone minimum"
                        value={formatMoney(minimumTopUp(breakdown, delivery.riderPayAmount) ?? 0)}
                      />
                    ) : null}
                    {breakdown.bonus ? <PayRow label="Busy-time bonus" value={formatMoney(breakdown.bonus)} /> : null}
                  </>
                ) : null}
                <PayRow label="Rider gets" value={<MoneyValue value={delivery.riderPayAmount} />} strong />
                {breakdown?.zone ?? delivery.zone ? (
                  <p className="pt-1 text-[12.5px] text-textMuted">Zone: {breakdown?.zone ?? delivery.zone?.name}</p>
                ) : null}
              </dl>
            )}
          </SectionCard>

          <SectionCard title="Details">
            <DetailFields className="-my-2.5">
              <DetailField label="Carried by" value={FLEET_LABELS[delivery.fleet]} />
              <DetailField
                label="Store"
                value={
                  delivery.store ? (
                    <Link to={`/stores/full/${delivery.store.id}`} className="underline-offset-2 hover:underline">
                      {delivery.store.name}
                    </Link>
                  ) : (
                    "—"
                  )
                }
              />
              <DetailField label="Pay zone" value={delivery.zone?.name ?? "None"} />
              <DetailField label="Created" value={formatDateTime(delivery.createdAt)} />
              <DetailField label="Rider accepted" value={delivery.acceptedAt ? formatDateTime(delivery.acceptedAt) : "—"} />
              <DetailField label="Picked up" value={delivery.pickedUpAt ? formatDateTime(delivery.pickedUpAt) : "—"} />
              <DetailField label="Delivered" value={delivery.deliveredAt ? formatDateTime(delivery.deliveredAt) : "—"} />
              <DetailField label="Hand-over attempts" value={String(delivery.attemptCount)} />
            </DetailFields>
          </SectionCard>
        </div>
      </div>

      <AssignRiderDialog
        target={assignTarget}
        onClose={() => setAssignTarget(null)}
        onAssigned={(name) => {
          setAssignTarget(null);
          showToast({ title: "Rider assigned", description: `${name} has been told about the delivery.`, tone: "success" });
          void reload(true);
        }}
      />

      <ReasonDialog
        open={dialog === "unassign"}
        title="Take the rider off this delivery?"
        description={`${delivery.rider?.fullName ?? "The rider"} stops carrying order ${delivery.orderNumber}. It goes back on offer to riders straight away.`}
        fieldLabel="Why are you taking them off?"
        placeholder="e.g. Rider hasn't moved for 20 minutes and isn't answering"
        quickReasons={UNASSIGN_REASONS}
        confirmLabel="Take rider off"
        isLoading={actionLoading}
        error={actionError}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => void runReasonAction("unassign", reason)}
      />

      <ReasonDialog
        open={dialog === "cancel"}
        title="Cancel this delivery?"
        description={`No rider will carry order ${delivery.orderNumber}. This only cancels the delivery; to cancel or refund the order itself, use the order page.`}
        fieldLabel="Why are you cancelling it?"
        placeholder="e.g. Store is out of stock and the order is being cancelled"
        quickReasons={CANCEL_REASONS}
        confirmLabel="Cancel delivery"
        danger
        isLoading={actionLoading}
        error={actionError}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => void runReasonAction("cancel", reason)}
      />
    </div>
  );
}

export default DeliveryDetailPage;

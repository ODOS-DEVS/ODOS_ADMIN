import { ExternalLink, KeyRound, PackageCheck, PackageX, Phone, UserMinus, UserPlus, XCircle } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  MAX_CODE_ATTEMPTS,
  cancelDelivery,
  confirmReturn,
  decideTripPay,
  fetchDropoffPhoto,
  getDelivery,
  reportLost,
  resetDeliveryCode,
  unassignDelivery,
} from "@/api/deliveryAdminApi";
import { AdminDetailHeader, AdminPageSkeleton, HeaderActionButton } from "@/components/admin/AdminShell";
import { AssignRiderDialog, type AssignTarget } from "@/components/delivery/AssignRiderDialog";
import {
  CallLink,
  DeliveryAccessNotice,
  DeliveryRail,
  DeliveryStatusPill,
  FleetTag,
  LINK_BUTTON,
  MapLink,
  MoneyValue,
  ReasonDialog,
  minimumTopUp,
} from "@/components/delivery/DeliveryUi";
import { DirectoryTable, type DirectoryColumn } from "@/components/directory/DirectoryTable";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DetailField, DetailFields } from "@/components/ui/DetailList";
import { ErrorState } from "@/components/ui/ErrorState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePolling } from "@/hooks/usePolling";
import { useRecordDetail } from "@/hooks/useRecordDetail";
import { useToast } from "@/hooks/useToast";
import type { DeliveryDetail, DeliveryOfferEntry, HandoverCode, HandoverCodeProof } from "@/types/delivery";
import {
  FLEET_LABELS,
  HANDOVER_CODE_LABELS,
  TRIP_KIND_META,
  actorLabel,
  deliveryEventLabel,
  deliveryStatusHint,
  failureReasonLabel,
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

const LOST_REASONS = [
  "Rider can't be reached",
  "Rider says it was stolen",
  "The store never got it back",
];

type ReasonAction = "unassign" | "cancel" | "return" | "lost";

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

/** After a failed try the rider set off again, so the reason belongs to the timeline only. */
const BACK_ON_TRACK: ReadonlySet<string> = new Set(["en_route_to_customer", "arrived_at_customer", "delivery_verification", "delivered"]);

function PayRow({ label, value, strong = false }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2 ${strong ? "border-t border-line font-semibold" : ""}`}>
      <dt className={strong ? "text-ink" : "text-textMuted"}>{label}</dt>
      <dd className="tabular-nums text-ink">{value}</dd>
    </div>
  );
}

/** Statuses where a code is in play: the rider is on the way to, or at, its holder. */
const CODE_LIVE: Record<HandoverCode, ReadonlySet<string>> = {
  pickup: new Set(["accepted", "en_route_to_pickup", "arrived_at_pickup", "pickup_verification"]),
  dropoff: new Set(["picked_up", "en_route_to_customer", "arrived_at_customer", "delivery_verification"]),
};

function codeState(code: HandoverCodeProof, which: HandoverCode, status: string) {
  if (code.verifiedAt) return { label: "Accepted", tone: "success" as const };
  if (code.locked) return { label: "Locked", tone: "danger" as const };
  if (CODE_LIVE[which].has(status)) return { label: "Waiting for the rider", tone: "warning" as const };
  return { label: "Not used", tone: "neutral" as const };
}

function HandoverRow({
  which,
  code,
  status,
  canReset,
  resetDeniedReason,
  onReset,
}: {
  which: HandoverCode;
  code: HandoverCodeProof;
  status: string;
  canReset: boolean;
  resetDeniedReason: string | null;
  onReset: () => void;
}) {
  const meta = HANDOVER_CODE_LABELS[which];
  const state = codeState(code, which, status);
  const tries =
    code.wrongAttempts > 0
      ? `${code.wrongAttempts} wrong ${code.wrongAttempts === 1 ? "try" : "tries"}`
      : code.verifiedAt
        ? "Right first time"
        : "No wrong tries";
  const left =
    !code.verifiedAt && !code.locked && code.attemptsLeft !== null && code.attemptsLeft < MAX_CODE_ATTEMPTS
      ? `, ${code.attemptsLeft} left before it locks`
      : "";
  return (
    <div className="min-w-0 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <p className="font-medium text-ink">{meta.title}</p>
          <p className="text-[12.5px] text-textMuted">Held by {meta.holder}. The rider types it to confirm the handover.</p>
        </div>
        <StatePill label={state.label} tone={state.tone} />
      </div>
      <p className="mt-1.5 text-[13.5px] text-ink">
        {code.verifiedAt ? (
          <>
            Accepted <time dateTime={code.verifiedAt}>{formatDateTime(code.verifiedAt)}</time>.{" "}
          </>
        ) : null}
        <span className={code.wrongAttempts > 0 ? "text-ink" : "text-textMuted"}>
          {tries}
          {left}.
        </span>
      </p>
      {code.locked && !code.verifiedAt ? (
        <div className="mt-2 space-y-2">
          <InlineAlert tone="danger">
            Locked after {MAX_CODE_ATTEMPTS} wrong tries. The rider can&apos;t finish this step until someone makes a new
            code.
          </InlineAlert>
          {canReset ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-control border border-lineStrong px-3 text-[13.5px] font-medium text-ink hover:bg-surfaceMuted max-sm:min-h-11"
            >
              <KeyRound className="size-3.5" aria-hidden />
              Reset code
            </button>
          ) : resetDeniedReason ? (
            <p className="text-[12.5px] text-textMuted">{resetDeniedReason}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The customer missed the rider, and the phone wasn't seen at the address: someone decides whether it's paid. */
function TripPay({
  settlement,
  canDecide,
  busy,
  onDecide,
}: {
  settlement: DeliveryDetail["settlement"];
  canDecide: boolean;
  busy: boolean;
  onDecide: (pay: boolean) => void;
}) {
  const away = settlement.arrivalDistanceM;
  return (
    <div className="space-y-3 text-[13.5px]">
      <p className="text-ink">
        {settlement.failedTripReview === "refused"
          ? "The customer was missed. An admin decided not to pay for this trip."
          : settlement.failedTripReview === "paid"
            ? "The customer was missed. The trip was paid."
            : "The rider says the customer couldn't be reached. Check before paying for the trip."}
      </p>
      <dl>
        <PayRow label="Pay for the trip" value={<MoneyValue value={settlement.failedTripAmount} />} />
        <PayRow
          label="Phone when they said they'd arrived"
          value={away === null ? "Position unknown" : away < 1000 ? `${away} m from the pin` : `${formatKm(away / 1000)} from the pin`}
        />
      </dl>
      {canDecide ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => onDecide(true)} disabled={busy}>
            Pay the rider
          </Button>
          <Button variant="secondary" onClick={() => onDecide(false)} disabled={busy}>
            Don&apos;t pay
          </Button>
        </div>
      ) : null}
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

  // The drop-off photo is private and needs the admin token, so fetch it as a
  // blob (only for staff allowed to see proof) and free the object URL after.
  const canSeeProof = can("delivery.view_proof");
  const photoAvailable = Boolean(delivery?.proof.dropoffPhotoAvailable);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!token || !photoAvailable || !canSeeProof) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    fetchDropoffPhoto(token, deliveryId)
      .then((url) => {
        if (cancelled) URL.revokeObjectURL(url);
        else {
          objectUrl = url;
          setPhotoUrl(url);
        }
      })
      .catch(() => setPhotoUrl(null));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setPhotoUrl(null);
    };
  }, [token, deliveryId, photoAvailable, canSeeProof]);

  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);
  const [dialog, setDialog] = useState<ReasonAction | null>(null);
  const [suspendRider, setSuspendRider] = useState(true);
  const [payShop, setPayShop] = useState(true);
  const [resetTarget, setResetTarget] = useState<HandoverCode | null>(null);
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
            {offer.askedByShop
              ? "One rider the store asked for"
              : offer.vendorId
                ? `${delivery?.store?.name ?? "The store"}'s riders`
                : offer.asked !== null
                  ? `${offer.asked} nearest ODOS ${offer.asked === 1 ? "rider" : "riders"}`
                  : "All ODOS riders"}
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

  const canManageRiders = can("delivery.manage_personnel");
  const allows = (action: "assign" | "unassign" | "cancel" | "confirm_return") => canAssign && delivery.allowedActions.includes(action);
  const awaiting = delivery.status === "pending_assignment" || delivery.status === "offered";
  const anyAction = delivery.allowedActions.length > 0;
  const breakdown = delivery.riderPayBreakdown;
  const trip = delivery.tripKind ? TRIP_KIND_META[delivery.tripKind] : null;
  const distanceKm = breakdown?.distanceKm ?? delivery.distanceKm;

  const openAssign = () =>
    setAssignTarget({
      deliveryId: delivery.id,
      orderNumber: delivery.orderNumber,
      fleet: delivery.fleet,
      store: delivery.store,
      currentRiderId: delivery.rider?.courierId ?? null,
      tripKind: delivery.tripKind,
    });

  async function runReasonAction(kind: ReasonAction, reason: string) {
    if (!token || !delivery) return;
    setActionLoading(true);
    setActionError(null);
    try {
      if (kind === "unassign") {
        await unassignDelivery(token, delivery.id, reason);
        showToast({
          title: "Rider taken off",
          description: trip ? "Every package on the trip is back on offer to riders." : "The delivery is back on offer to riders.",
          tone: "success",
        });
      } else if (kind === "return") {
        await confirmReturn(token, delivery.id, reason);
        showToast({ title: "Return confirmed", description: "The store has the package. The delivery is closed.", tone: "success" });
      } else if (kind === "lost") {
        await reportLost(token, delivery.id, { reason, suspendRider, payShop });
        showToast({ title: "Reported lost", description: "The customer is being refunded and the store has been told.", tone: "success" });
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

  async function runTripPay(pay: boolean) {
    if (!token || !delivery) return;
    setActionLoading(true);
    try {
      await decideTripPay(token, delivery.id, pay);
      showToast({ title: pay ? "Rider paid for the trip" : "Trip not paid", tone: "success" });
      await reload(true);
    } catch (failure) {
      showToast({ title: failure instanceof Error ? failure.message : "That didn't work. Try again.", tone: "error" });
    } finally {
      setActionLoading(false);
    }
  }

  async function runReset(which: HandoverCode) {
    if (!token || !delivery) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await resetDeliveryCode(token, delivery.id, which);
      showToast({
        title: "New code made",
        description:
          which === "pickup"
            ? "The store sees the new code on its order page. The rider asks them for it."
            : "The customer sees the new code on their order page and gets a notification.",
        tone: "success",
      });
      setResetTarget(null);
      await reload(true);
    } catch (resetFailure) {
      setActionError(resetFailure instanceof Error ? resetFailure.message : "That didn't work. Try again.");
    } finally {
      setActionLoading(false);
    }
  }

  const { proof, settlement } = delivery;
  const hasPhoto = proof.dropoffPhotoAvailable && Boolean(photoUrl);
  const isDelivered = delivery.status === "delivered";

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
            {allows("confirm_return") ? (
              <HeaderActionButton
                variant="secondary"
                leftIcon={<PackageCheck className="size-4" />}
                onClick={() => {
                  setActionError(null);
                  setDialog("return");
                }}
              >
                Confirm it&apos;s back
              </HeaderActionButton>
            ) : null}
            {canManageRiders && delivery.allowedActions.includes("report_lost") ? (
              <HeaderActionButton
                variant="danger"
                leftIcon={<PackageX className="size-4" />}
                onClick={() => {
                  setActionError(null);
                  setSuspendRider(true);
                  setDialog("lost");
                }}
              >
                Report lost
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
        {trip ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surfaceMuted px-3.5 py-2.5">
            <div className="min-w-0 flex-1 basis-[14rem] text-[13.5px]">
              <p className="font-medium text-ink">Part of a {trip.label.toLowerCase()}</p>
              <p className="text-textMuted">{trip.hint}</p>
            </div>
            <Link to={`/delivery/trips?trip=${delivery.tripId}`} className={LINK_BUTTON}>
              See the whole trip
            </Link>
          </div>
        ) : null}
        {delivery.isLate ? (
          <InlineAlert tone="warning" className="mt-4">
            This delivery is running late.{" "}
            {delivery.rider
              ? `Call ${delivery.rider.fullName} to check where they are.`
              : "Nobody has claimed it. Assign a rider or check the store has marked it ready."}
          </InlineAlert>
        ) : null}
        {delivery.payMissing ? (
          <InlineAlert tone="warning" className="mt-4">
            No rider pay. No zone covered this pickup and there is no default zone, so{" "}
            {delivery.rider ? delivery.rider.fullName : "the rider"} gets nothing for it in the app. Add a zone in Zones
            &amp; pricing, and settle what they are owed outside the app.
          </InlineAlert>
        ) : null}
        {proof.pickup.locked && !proof.pickup.verifiedAt ? (
          <InlineAlert tone="danger" className="mt-4">
            The pickup code is locked. See Handover below.
          </InlineAlert>
        ) : null}
        {proof.dropoff.locked && !proof.dropoff.verifiedAt ? (
          <InlineAlert tone="danger" className="mt-4">
            The drop-off code is locked. See Handover below.
          </InlineAlert>
        ) : null}
        {!BACK_ON_TRACK.has(delivery.status) && (delivery.failureReason || delivery.failureNote) ? (
          <InlineAlert tone="danger" className="mt-4">
            <span className="font-medium">{failureReasonLabel(delivery.failureReason)}</span>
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
                {delivery.customerPhone ? (
                  <a
                    href={`tel:${delivery.customerPhone}`}
                    className="mt-1.5 flex w-fit items-center gap-1.5 text-[13px] text-ink underline-offset-2 hover:underline max-sm:py-2"
                  >
                    <Phone className="size-3.5 shrink-0" aria-hidden />
                    Call {delivery.customerName ?? "the customer"}, {delivery.customerPhone}
                  </a>
                ) : null}
              </Stop>
            </div>
          </SectionCard>

          <SectionCard
            title="Handover"
            description="Proof the package changed hands: the store gives the rider a code at pickup, the customer gives one at the door."
          >
            <div className="divide-y divide-lineSoft">
              {(["pickup", "dropoff"] as const).map((which) => (
                <HandoverRow
                  key={which}
                  which={which}
                  code={proof[which]}
                  status={delivery.status}
                  canReset={canAssign}
                  resetDeniedReason={deniedReason("deliveryAssign")}
                  onReset={() => {
                    setActionError(null);
                    setResetTarget(which);
                  }}
                />
              ))}
              {hasPhoto ? (
                <div className="min-w-0 py-3 last:pb-0">
                  <p className="font-medium text-ink">Drop-off photo</p>
                  <p className="text-[12.5px] text-textMuted">
                    The rider couldn&apos;t reach the customer and took this instead of a code
                    {proof.dropoffPhotoAt ? `, ${formatDateTime(proof.dropoffPhotoAt)}` : ""}. It doesn&apos;t count as
                    delivered until the customer confirms or an admin resolves it.
                  </p>
                  <a
                    href={photoUrl ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 block w-full max-w-[16rem] overflow-hidden rounded-control border border-line"
                  >
                    <img
                      src={photoUrl ?? undefined}
                      alt="Where the rider left the package"
                      className="aspect-[4/3] w-full object-cover"
                      loading="lazy"
                    />
                    <span className="sr-only"> (opens the full photo in a new tab)</span>
                  </a>
                </div>
              ) : null}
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
                  <CallLink phone={delivery.rider.phoneNumber} />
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

          {delivery.fleet === "vendor" ? null : (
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
                  {breakdown?.trip ? (
                    <>
                      <PayRow label="Pay for the whole trip" value={formatMoney(breakdown.trip.total)} />
                      {breakdown.trip.packages > 1 ? (
                        <PayRow label="Shared over" value={`${breakdown.trip.packages} packages`} />
                      ) : null}
                    </>
                  ) : breakdown ? (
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
                  <PayRow
                    label={breakdown?.trip ? "For this package" : "Rider gets"}
                    value={<MoneyValue value={delivery.riderPayAmount} />}
                    strong
                  />
                  {breakdown?.zone ?? delivery.zone ? (
                    <p className="pt-1 text-[12.5px] text-textMuted">Zone: {breakdown?.zone ?? delivery.zone?.name}</p>
                  ) : null}
                </dl>
              )}
            </SectionCard>
          )}

          <SectionCard title="Settlement" description="What the rider's ODOS wallet got for this delivery.">
            {delivery.fleet === "vendor" ? (
              <p className="text-[13.5px] text-ink">
                The store pays its own rider for this one. Nothing goes to an ODOS wallet, and the delivery fee stays with
                the store.
              </p>
            ) : settlement.riderCredited ? (
              <dl className="text-[13.5px]">
                <PayRow label="Rider credited" value="Yes" />
                <PayRow label="Amount" value={<MoneyValue value={settlement.amount ?? delivery.riderPayAmount} />} />
                {settlement.creditedAt ? <PayRow label="Credited" value={formatDateTime(settlement.creditedAt)} /> : null}
              </dl>
            ) : settlement.failedTripReview ? (
              <TripPay
                settlement={settlement}
                canDecide={canManageRiders && delivery.allowedActions.includes("review_trip_pay")}
                busy={actionLoading}
                onDecide={(pay) => void runTripPay(pay)}
              />
            ) : isDelivered && delivery.payMissing ? (
              <InlineAlert tone="warning">Not credited. There was no rider pay to credit.</InlineAlert>
            ) : isDelivered ? (
              <InlineAlert tone="warning">
                Delivered but not credited yet. If this doesn&apos;t change within a few minutes, check the timeline.
              </InlineAlert>
            ) : (
              <dl className="text-[13.5px]">
                <PayRow label="Rider credited" value="Not yet" />
                <p className="pt-1 text-[12.5px] text-textMuted">
                  ODOS credits the rider&apos;s wallet when the customer&apos;s code is accepted.
                </p>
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

      <ConfirmDialog
        open={resetTarget !== null}
        title={resetTarget === "pickup" ? "Make a new pickup code?" : "Make a new drop-off code?"}
        description={
          resetTarget === "pickup"
            ? "The old code stops working. The store sees the new one on its order page, and the rider gets 5 fresh tries."
            : "The old code stops working. The customer sees the new one on their order page and gets a notification. The rider gets 5 fresh tries."
        }
        confirmLabel="Make a new code"
        isLoading={actionLoading}
        onClose={() => {
          if (!actionLoading) setResetTarget(null);
        }}
        onConfirm={() => resetTarget && void runReset(resetTarget)}
        extraContent={
          <div className="space-y-3">
            <p className="text-[13.5px] text-ink">
              Call {resetTarget === "pickup" ? "the store" : "the customer"} first if you can. Too many wrong tries can mean
              the rider is at the wrong place.
            </p>
            {actionError ? <InlineAlert tone="danger">{actionError}</InlineAlert> : null}
          </div>
        }
      />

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
        title={trip ? `Take the rider off ${trip.whole}?` : "Take the rider off this delivery?"}
        description={
          trip
            ? `Order ${delivery.orderNumber} travels with other packages, so ${delivery.rider?.fullName ?? "the rider"} comes off ${trip.whole}, not just this one. All of it goes back on offer to riders straight away.`
            : `${delivery.rider?.fullName ?? "The rider"} stops carrying order ${delivery.orderNumber}. It goes back on offer to riders straight away.`
        }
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
        open={dialog === "return"}
        title="Is the package back at the store?"
        description="Call the store and hear it from them. Confirming closes the delivery, can pay the rider for the trip and lets the customer be refunded."
        fieldLabel="Who at the store told you?"
        placeholder="e.g. Ama at the counter, by phone at 3:20"
        helper="Saved to the audit log."
        confirmLabel="Confirm it's back"
        isLoading={actionLoading}
        error={actionError}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => void runReasonAction("return", reason)}
      />

      <ReasonDialog
        open={dialog === "lost"}
        title="Report this package lost?"
        description={`The customer is refunded in full for order ${delivery.orderNumber}, and the rider isn't paid. This can't be undone.`}
        fieldLabel="What happened?"
        placeholder="e.g. Rider's phone has been off for two days"
        helper="Saved to the audit log."
        quickReasons={LOST_REASONS}
        confirmLabel="Report lost and refund"
        danger
        isLoading={actionLoading}
        error={actionError}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => void runReasonAction("lost", reason)}
      >
        <label className="flex min-h-11 items-center gap-2.5 text-[13.5px] text-ink">
          <input
            type="checkbox"
            checked={suspendRider}
            onChange={(event) => setSuspendRider(event.target.checked)}
            className="size-4 accent-accent"
          />
          Suspend {delivery.rider?.fullName ?? "the rider"} while you look into it
        </label>
        {delivery.fleet === "odos" ? (
          <>
            <label className="flex min-h-11 items-center gap-2.5 text-[13.5px] text-ink">
              <input
                type="checkbox"
                checked={payShop}
                onChange={(event) => setPayShop(event.target.checked)}
                className="size-4 accent-accent"
              />
              Repay the store what the sale would have earned it
            </label>
            <p className="text-[12.5px] text-textMuted">
              ODOS was carrying it, so ODOS covers the loss. Untick this only if the loss looks arranged.
            </p>
          </>
        ) : null}
      </ReasonDialog>

      <ReasonDialog
        open={dialog === "cancel"}
        title="Cancel this delivery?"
        description={`${
          trip
            ? `Only this package comes off the trip. The rest of ${trip.whole} goes on.`
            : `No rider will carry order ${delivery.orderNumber}.`
        } This only cancels the delivery; to cancel or refund the order itself, use the order page.`}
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

import type { StateTone } from "@/components/directory/StatePill";
import type {
  DayBookingStatus,
  DeliveryFleet,
  DeliveryStatus,
  DeliveryStatusGroup,
  MomoNetwork,
  RiderApplicationStatus,
  RiderPayoutStatus,
  TripKind,
  TripStatus,
  VendorDeliveryMode,
} from "@/types/delivery";

/**
 * Every word the Delivery area uses for a delivery's state, in one place.
 *
 * Labels are written from the operator's side of the desk ("Waiting for a
 * rider", not "pending_assignment"). Tones follow the admin's one-meaning-per-
 * colour rule: amber waiting on someone, blue moving, green done, red needs a
 * person, grey closed.
 */
export const DELIVERY_STATUS_META: Record<DeliveryStatus, { label: string; tone: StateTone; hint: string }> = {
  pending_assignment: {
    label: "Waiting for a rider",
    tone: "warning",
    hint: "No rider has this yet. It is offered again automatically, or you can assign one.",
  },
  offered: {
    label: "Offered to riders",
    tone: "warning",
    hint: "Riders can see this and claim it. Nobody has yet.",
  },
  accepted: { label: "Rider assigned", tone: "info", hint: "A rider has it and has not set off yet." },
  en_route_to_pickup: { label: "Heading to the store", tone: "info", hint: "The rider is on the way to collect." },
  arrived_at_pickup: { label: "At the store", tone: "info", hint: "The rider is waiting at the store." },
  pickup_verification: {
    label: "Checking pickup code",
    tone: "info",
    hint: "The store and rider are confirming the handover.",
  },
  picked_up: { label: "Picked up", tone: "info", hint: "The rider has the parcel." },
  en_route_to_customer: {
    label: "On the way to the customer",
    tone: "info",
    hint: "The rider is heading to the drop-off.",
  },
  arrived_at_customer: { label: "At the customer", tone: "info", hint: "The rider has reached the drop-off." },
  delivery_verification: {
    label: "Checking delivery code",
    tone: "info",
    hint: "The customer and rider are confirming the handover.",
  },
  delivered: { label: "Delivered", tone: "success", hint: "The customer has the order." },
  customer_unavailable: {
    label: "Customer unavailable",
    tone: "danger",
    hint: "The rider could not reach the customer at the drop-off.",
  },
  delivery_failed: { label: "Delivery failed", tone: "danger", hint: "This attempt did not reach the customer." },
  return_required: {
    label: "Needs returning to the store",
    tone: "danger",
    hint: "The parcel has to go back to the store.",
  },
  returning_to_vendor: { label: "Returning to the store", tone: "warning", hint: "The rider is taking it back." },
  returned: { label: "Returned to the store", tone: "neutral", hint: "The store has the parcel back." },
  cancelled: { label: "Cancelled", tone: "neutral", hint: "This delivery will not go ahead." },
  disputed: { label: "Disputed", tone: "danger", hint: "Someone has disputed how this delivery went." },
};

export function deliveryStatusLabel(status: string): string {
  return DELIVERY_STATUS_META[status as DeliveryStatus]?.label ?? humanize(status);
}

export function deliveryStatusTone(status: string): StateTone {
  return DELIVERY_STATUS_META[status as DeliveryStatus]?.tone ?? "neutral";
}

export function deliveryStatusHint(status: string): string | null {
  return DELIVERY_STATUS_META[status as DeliveryStatus]?.hint ?? null;
}

/** Statuses before the rider has the parcel: the only ones that can be unassigned or cancelled. */
export const PRE_PICKUP_STATUSES: ReadonlySet<string> = new Set([
  "pending_assignment",
  "offered",
  "accepted",
  "en_route_to_pickup",
  "arrived_at_pickup",
  "pickup_verification",
]);

export const DELIVERY_GROUP_TABS: Array<{ value: DeliveryStatusGroup | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "awaiting", label: "Waiting for a rider" },
  { value: "active", label: "On the road" },
  { value: "problem", label: "Problems" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

/** The milestones drawn on the delivery rail, and the statuses that have reached each. */
export const DELIVERY_MILESTONES: Array<{ label: string; reachedBy: DeliveryStatus[] }> = [
  {
    label: "Rider assigned",
    reachedBy: [
      "accepted",
      "en_route_to_pickup",
      "arrived_at_pickup",
      "pickup_verification",
      "picked_up",
      "en_route_to_customer",
      "arrived_at_customer",
      "delivery_verification",
      "delivered",
    ],
  },
  {
    label: "At the store",
    reachedBy: [
      "arrived_at_pickup",
      "pickup_verification",
      "picked_up",
      "en_route_to_customer",
      "arrived_at_customer",
      "delivery_verification",
      "delivered",
    ],
  },
  {
    label: "Picked up",
    reachedBy: ["picked_up", "en_route_to_customer", "arrived_at_customer", "delivery_verification", "delivered"],
  },
  { label: "At the customer", reachedBy: ["arrived_at_customer", "delivery_verification", "delivered"] },
  { label: "Delivered", reachedBy: ["delivered"] },
];

/* ---------- Timeline events ---------- */

const EVENT_LABELS: Record<string, string> = {
  created: "Delivery created",
  offer: "Offered to riders",
  offered: "Offered to riders",
  widened_to_odos_pool: "Offered to ODOS riders (store's riders did not claim it)",
  expire_offer: "Offer expired with no taker",
  claim: "Rider claimed it",
  assign: "Rider assigned",
  admin_assign: "Rider assigned by an admin",
  admin_assigned: "Rider assigned by an admin",
  unassign: "Rider taken off",
  admin_unassign: "Rider taken off by an admin",
  release: "Rider gave it back",
  start_pickup: "Rider set off for the store",
  arrive_at_pickup: "Rider arrived at the store",
  begin_pickup_verification: "Pickup code check started",
  complete_pickup: "Rider picked it up",
  start_dropoff: "Rider set off for the customer",
  arrive_at_customer: "Rider arrived at the customer",
  begin_delivery_verification: "Delivery code check started",
  complete_delivery: "Delivered",
  report_customer_unavailable: "Customer unavailable",
  fail_delivery: "Delivery failed",
  require_return: "Return to store needed",
  start_return: "Rider heading back to the store",
  complete_return: "Returned to the store",
  cancel: "Delivery cancelled",
  admin_cancel: "Cancelled by an admin",
  dispute: "Delivery disputed",
  verify_pickup: "Store's code accepted, rider has the package",
  pickup_verified: "Store's code accepted, rider has the package",
  verify_dropoff: "Customer's code accepted, delivered",
  dropoff_verified: "Customer's code accepted, delivered",
  wrong_code: "Wrong code typed",
  code_mismatch: "Wrong code typed",
  confirm_received: "Customer confirmed they got it",
  code_wrong: "Wrong code typed",
  code_locked: "Code locked after too many wrong tries",
  code_reset: "New code made by an admin",
  reset_code: "New code made by an admin",
  dropoff_photo: "Rider took a photo at the address",
  pay_missing: "No rider pay: no zone covered this delivery",
  rider_credited: "Rider's wallet credited",
  rider_credited_failed_trip: "Rider paid for a trip the customer missed",
  delivery_settlement: "Rider's wallet credited",
  report_lost: "Reported lost",
  overdue_delivery: "Over 3 hours with the rider and not delivered",
  overdue_return: "Over a day and still not back at the store",
  offer_declined: "A rider declined the offer",
  decline_offer: "A rider declined the offer",
  rider_silent: "Rider's phone went quiet",
  taken_over: "Another rider took it over",
  rider_credited_handover: "First rider paid for their part",
  rider_told_earned: "Rider told what they earned",
  rider_credited_waiting: "Rider paid for waiting at the store",
  rider_credited_wasted_trip: "Rider paid for a trip called off at the store",
};

export function deliveryEventLabel(kind: string): string {
  return EVENT_LABELS[kind] ?? DELIVERY_STATUS_META[kind as DeliveryStatus]?.label ?? humanize(kind);
}

const ACTOR_LABELS: Record<string, string> = {
  courier: "Rider",
  rider: "Rider",
  vendor: "Store",
  customer: "Customer",
  admin: "Admin",
  system: "ODOS",
};

export function actorLabel(role: string | null | undefined): string | null {
  if (!role) return null;
  return ACTOR_LABELS[role] ?? humanize(role);
}

/* ---------- Trips, riders' days and alerts ---------- */

export const TRIP_KIND_META: Record<TripKind, { label: string; hint: string; whole: string }> = {
  combined: {
    label: "Combined trip",
    hint: "One rider collects from several stores for this order and brings everything in one visit.",
    whole: "the whole trip",
  },
  day: {
    label: "Rider's day",
    hint: "One rider collects many orders, then delivers them one after another.",
    whole: "the whole day's round",
  },
};

export const TRIP_STATUS_META: Record<TripStatus, { label: string; tone: StateTone }> = {
  waiting: { label: "Waiting for a rider", tone: "warning" },
  offered: { label: "Waiting for the rider's answer", tone: "warning" },
  active: { label: "Under way", tone: "info" },
  done: { label: "Finished", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const BOOKING_STATUS_META: Record<DayBookingStatus, { label: string; tone: StateTone }> = {
  booked: { label: "Booked", tone: "success" },
  running: { label: "Has a round", tone: "info" },
  no_run: { label: "Too few orders", tone: "neutral" },
};

export const ALERT_KIND_META = {
  danger: { label: "Danger", tone: "danger" },
  breakdown: { label: "Breakdown", tone: "warning" },
} as const;

/* ---------- Offers ---------- */

const OFFER_STATUS_META: Record<string, { label: string; tone: StateTone }> = {
  open: { label: "Open", tone: "warning" },
  claimed: { label: "Claimed", tone: "success" },
  expired: { label: "Expired", tone: "neutral" },
  closed: { label: "Closed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export function offerStatusMeta(status: string) {
  return OFFER_STATUS_META[status] ?? { label: humanize(status), tone: "neutral" as StateTone };
}

const CLOSED_REASONS: Record<string, string> = {
  expired: "Nobody claimed it in time",
  superseded: "Replaced by a newer offer",
  cancelled: "Cancelled",
  order_closed: "The order was closed",
  widened: "Widened to ODOS riders",
  widened_to_odos_pool: "Widened to ODOS riders",
  admin_assigned: "An admin assigned a rider",
};

export function offerClosedReasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  return CLOSED_REASONS[reason] ?? humanize(reason);
}

const FAILURE_REASONS: Record<string, string> = {
  customer_unavailable: "Nobody answered at the door",
  customer_refused: "The customer didn't want it",
  address_not_found: "The rider couldn't find the address",
  package_damaged: "The package is damaged",
  shop_not_ready: "The store wasn't ready",
  rider_unable: "The rider couldn't do it",
};

export const failureReasonLabel = (reason: string | null): string =>
  reason ? (FAILURE_REASONS[reason] ?? humanize(reason)) : "Delivery problem";

/* ---------- Fleets, modes, riders ---------- */

export const FLEET_LABELS: Record<DeliveryFleet, string> = {
  odos: "ODOS rider",
  vendor: "Store's own rider",
};

export const FLEET_SHORT_LABELS: Record<DeliveryFleet, string> = {
  odos: "ODOS",
  vendor: "Store",
};

export const MODE_META: Record<VendorDeliveryMode, { label: string; description: string; tone: StateTone }> = {
  own: {
    label: "Own riders",
    description: "The store delivers with its own riders or its own arrangement. ODOS riders only when it asks per order.",
    tone: "neutral",
  },
  odos: {
    label: "ODOS riders",
    description: "Every order is offered straight to ODOS riders.",
    tone: "success",
  },
  hybrid: {
    label: "Both, store first",
    description: "The store's riders get first refusal. If nobody claims it in time, ODOS riders can take it.",
    tone: "info",
  },
};

export const APPLICATION_STATUS_META: Record<RiderApplicationStatus, { label: string; tone: StateTone }> = {
  pending: { label: "Waiting for review", tone: "warning" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "neutral" },
};

const VEHICLE_LABELS: Record<string, string> = {
  motorbike: "Motorbike",
  motorcycle: "Motorbike",
  okada: "Motorbike",
  bicycle: "Bicycle",
  bike: "Bicycle",
  car: "Car",
  tricycle: "Tricycle",
  van: "Van",
  truck: "Truck",
  foot: "On foot",
  walking: "On foot",
};

export function vehicleLabel(value: string | null | undefined): string {
  if (!value) return "Not given";
  return VEHICLE_LABELS[value.toLowerCase()] ?? humanize(value);
}

/* ---------- Handover codes and rider payouts ---------- */

export const HANDOVER_CODE_LABELS = {
  pickup: { title: "Pickup code", holder: "the store", short: "Pickup" },
  dropoff: { title: "Drop-off code", holder: "the customer", short: "Drop-off" },
} as const;

export const PAYOUT_STATUS_META: Record<RiderPayoutStatus, { label: string; tone: StateTone }> = {
  pending: { label: "Waiting for review", tone: "warning" },
  approved: { label: "Approved, not paid yet", tone: "info" },
  paid: { label: "Paid", tone: "success" },
  rejected: { label: "Rejected", tone: "neutral" },
};

export const MOMO_NETWORK_LABELS: Record<MomoNetwork, string> = {
  mtn: "MTN MoMo",
  telecel: "Telecel Cash",
  airteltigo: "AirtelTigo Money",
};

/** The network's name, or what the API sent if it isn't one we know. */
export function momoNetworkLabel(network: MomoNetwork | null, raw?: string | null): string {
  if (network) return MOMO_NETWORK_LABELS[network];
  return raw ? humanize(raw) : "Network not given";
}

/** "024 555 6677" for a local 10-digit number; anything else as sent. */
export function formatPhone(value: string | null | undefined): string {
  if (!value) return "—";
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return value;
}

/* ---------- Numbers ---------- */

/** "12 min", "1 h 05 min", "1 day 3 h", "37 days". */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "—";
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const hours = Math.floor(rounded / 60);
  if (hours >= 48) {
    const days = Math.floor(hours / 24);
    return `${days.toLocaleString()} days`;
  }
  if (hours >= 24) return `1 day ${hours - 24} h`;
  const rest = rounded % 60;
  return rest ? `${hours} h ${String(rest).padStart(2, "0")} min` : `${hours} h`;
}

/** Rates may come as 0–1 or 0–100; both read as a whole percentage. */
export function formatRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return "—";
  const percent = rate <= 1 ? rate * 100 : rate;
  return `${Math.round(percent)}%`;
}

export function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined || !Number.isFinite(km)) return "—";
  return `${km.toFixed(1)} km`;
}

/** "4 min ago", "2 h ago", "3 days ago". */
export function formatAgo(value: string | null | undefined, now = Date.now()): string {
  if (!value) return "—";
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return "—";
  const minutes = Math.max(0, Math.round((now - then) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** "Today", "Tomorrow" or "Thu 31 Dec" for a plain yyyy-mm-dd date. */
export function formatDay(date: string, now = Date.now()): string {
  // Ghana is on UTC all year, so the UTC date is the date there.
  const dayFrom = (offset: number) => new Date(now + offset * 86_400_000).toISOString().slice(0, 10);
  if (date === dayFrom(0)) return "Today";
  if (date === dayFrom(1)) return "Tomorrow";
  if (date === dayFrom(-1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(date),
  );
}

/** Minutes since a timestamp, for "waiting 23 min". */
export function minutesSince(value: string | null | undefined, now = Date.now()): number | null {
  if (!value) return null;
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return null;
  return Math.max(0, Math.round((now - then) / 60_000));
}

function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Unknown";
}

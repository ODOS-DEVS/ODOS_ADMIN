import { API_BASE_URL, requestJson } from "@/api/client";
import type {
  DayBookingStatus,
  DeliveryAction,
  DeliveryDetailStage2,
  DeliveryDetail,
  DeliveryEventEntry,
  DeliveryFleet,
  DeliveryListItem,
  DeliveryOfferEntry,
  DeliveryOverview,
  DeliveryQuote,
  DeliveryRiderRef,
  DeliveryStatus,
  DeliveryStatusGroup,
  DeliveryZone,
  DeliveryZoneInput,
  HandoverCode,
  HandoverCodeProof,
  MomoNetwork,
  NamedRef,
  RiderAlert,
  RiderCandidate,
  RiderApplicationDetail,
  RiderApplicationListItem,
  RiderApplicationStatus,
  RiderDetail,
  RiderListItem,
  RiderPayBreakdown,
  RiderPayout,
  RiderPayoutStatus,
  RiderStatus,
  TripBoard,
  TripKind,
  TripStatus,
  VendorDeliveryMode,
  VendorFleetItem,
} from "@/types/delivery";
import type { AdminPage } from "@/types/pagination";

/**
 * The admin Delivery area: `/admin/delivery/*` (backend
 * `app/routes/admin_delivery.py`).
 *
 * Written against the stage-1 delivery contract while the backend was built in
 * parallel. Two things are deliberately tolerant so a small difference in the
 * real shapes does not break a page:
 *
 * - Lists accept the admin convention `{items, has_more}`, a paged
 *   `{items, total, page, page_size}`, or a bare array; requests send both
 *   `limit/offset` and `page/page_size` (FastAPI ignores the pair it does not
 *   declare).
 * - Money arrives as decimal strings ("12.50") and is parsed to numbers for
 *   display only. Anything sent back (zone pay) is sent as the typed string.
 */

/* ---------- Wire shapes ---------- */

type Money = string | number | null | undefined;

type BackendRef = { id: string | number; name?: string | null } | null | undefined;

type BackendRiderRef =
  | { courier_id: string; full_name?: string | null; phone_number?: string | null }
  | null
  | undefined;

type BackendOverview = {
  awaiting_rider?: number | null;
  in_progress?: number | null;
  delivered_today?: number | null;
  failed_today?: number | null;
  riders_online?: { odos?: number | null; vendor?: number | null } | null;
  pending_applications?: number | null;
  avg_minutes_to_pickup_today?: number | null;
  on_time_rate_7d?: number | null;
  late_now?: number | null;
  pay_missing_count?: number | null;
};

type BackendDeliveryListItem = {
  id: string;
  order_id: string;
  order_number?: string | null;
  status: string;
  fleet?: string | null;
  store?: BackendRef;
  rider?: BackendRiderRef;
  zone?: BackendRef;
  dropoff_area?: string | null;
  distance_km?: Money;
  rider_pay_amount?: Money;
  created_at: string;
  accepted_at?: string | null;
  picked_up_at?: string | null;
  delivered_at?: string | null;
  is_late?: boolean | null;
  trip_id?: string | null;
  trip_kind?: string | null;
};

type BackendPayBreakdown = {
  base?: Money;
  distance?: Money;
  bonus?: Money;
  zone?: string | null;
  distance_km?: Money;
  trip_total?: Money;
  packages?: number | null;
} | null;

type BackendDeliveryEvent = {
  id: string | number;
  kind?: string | null;
  event?: string | null;
  status?: string | null;
  to_status?: string | null;
  actor_role?: string | null;
  actor_type?: string | null;
  actor_name?: string | null;
  note?: string | null;
  created_at?: string | null;
  occurred_at?: string | null;
};

type BackendDeliveryOffer = {
  id: string;
  status: string;
  vendor_id?: string | null;
  created_at: string;
  sla_deadline?: string | null;
  claimed_at?: string | null;
  closed_reason?: string | null;
  asked?: number | null;
  requested_by?: string | null;
};

/** One handover code, when the API nests it (`proof.pickup`). */
type BackendCodeProof = {
  verified_at?: string | null;
  wrong_attempts?: number | null;
  failed_attempts?: number | null;
  attempts?: number | null;
  attempts_left?: number | null;
  locked?: boolean | null;
  locked_at?: string | null;
} | null;

/**
 * Stage-2 proof block. Read both nested (`proof.pickup.locked`) and flat
 * (`proof.pickup_locked`, or the same keys on the delivery itself) so either
 * serialisation works.
 */
type BackendProof = {
  pickup?: BackendCodeProof;
  dropoff?: BackendCodeProof;
  /** What the backend actually sends: `proof.pickup_code` / `proof.dropoff_code`. */
  pickup_code?: BackendCodeProof;
  dropoff_code?: BackendCodeProof;
  dropoff_photo_available?: boolean | null;
  pickup_verified_at?: string | null;
  dropoff_verified_at?: string | null;
  pickup_wrong_attempts?: number | null;
  dropoff_wrong_attempts?: number | null;
  pickup_attempts_left?: number | null;
  dropoff_attempts_left?: number | null;
  pickup_locked?: boolean | null;
  dropoff_locked?: boolean | null;
  dropoff_photo_url?: string | null;
  dropoff_photo_at?: string | null;
} | null;

type BackendSettlement = {
  rider_credited?: boolean | null;
  amount?: Money;
  rider_credited_amount?: Money;
  credited_amount?: Money;
  paid_by?: "odos" | "vendor" | null;
  pay_missing?: boolean | null;
  credited_at?: string | null;
  rider_credited_at?: string | null;
  failed_trip_review?: string | null;
  failed_trip_amount?: Money;
  arrival_distance_m?: number | null;
} | null;

type BackendDeliveryDetail = BackendDeliveryListItem & BackendProof & {
  proof?: BackendProof;
  code_attempts_left?: { pickup?: number | null; dropoff?: number | null } | null;
  settlement?: BackendSettlement;
  rider_credited?: boolean | null;
  rider_credited_amount?: Money;
  rider_credited_at?: string | null;
  pay_missing?: boolean | null;
  pickup_name?: string | null;
  pickup_address?: string | null;
  pickup_latitude?: Money;
  pickup_longitude?: Money;
  dropoff_address?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  dropoff_latitude?: Money;
  dropoff_longitude?: Money;
  rider_pay_breakdown?: BackendPayBreakdown;
  failure_reason?: string | null;
  failure_note?: string | null;
  attempt_count?: number | null;
  events?: BackendDeliveryEvent[] | null;
  offers?: BackendDeliveryOffer[] | null;
  allowed_actions?: string[] | null;
};

type BackendRiderListItem = {
  courier_id: string;
  user_id?: string | null;
  full_name?: string | null;
  phone_number?: string | null;
  fleet?: string | null;
  vendor?: BackendRef;
  vehicle_type?: string | null;
  plate_number?: string | null;
  status?: string | null;
  is_online?: boolean | null;
  location_updated_at?: string | null;
  total_deliveries?: number | null;
  rating?: Money;
  active_delivery_id?: string | null;
  current_latitude?: Money;
  current_longitude?: Money;
  joined_at?: string | null;
};

type BackendRiderDetail = BackendRiderListItem & {
  stats_30d?: {
    delivered?: number | null;
    failed?: number | null;
    cancelled?: number | null;
    on_time_rate?: number | null;
    avg_minutes_to_pickup?: number | null;
    earnings?: Money;
  } | null;
  suspended_reason?: string | null;
  suspended_at?: string | null;
  licence_expires_at?: string | null;
  application_id?: string | null;
  recent_deliveries?: BackendDeliveryListItem[] | null;
};

type BackendApplicationListItem = {
  id: string;
  user_id?: string | null;
  full_name?: string | null;
  phone_number?: string | null;
  vehicle_type?: string | null;
  region?: string | null;
  city?: string | null;
  status?: string | null;
  submitted_at?: string | null;
  vendor?: BackendRef;
};

type BackendApplicationDetail = BackendApplicationListItem & {
  plate_number?: string | null;
  ghana_card_number?: string | null;
  licence_number?: string | null;
  licence_expires_at?: string | null;
  id_document_url?: string | null;
  licence_document_url?: string | null;
  vehicle_photo_url?: string | null;
  rejection_reason?: string | null;
  reviewed_at?: string | null;
  reviewed_by_name?: string | null;
  reviewed_by?: string | { full_name?: string | null; name?: string | null } | null;
  courier_id?: string | null;
  documents?: string[] | null;
  matches?: Array<{ application_id: string; full_name: string; status: string; same: string[] }> | null;
};

type BackendVendorFleet = {
  store_id: string;
  store_name?: string | null;
  delivery_mode?: string | null;
  hybrid_fallback_minutes?: number | null;
  odos_delivery_since?: string | null;
  rider_count?: number | null;
  riders_online?: number | null;
  deliveries_30d?: number | null;
  city?: string | null;
};

type BackendZone = {
  id: string;
  name: string;
  region?: string | null;
  city?: string | null;
  center_latitude: Money;
  center_longitude: Money;
  radius_km: Money;
  is_active?: boolean | null;
  is_default?: boolean | null;
  rider_base_pay: Money;
  rider_per_km: Money;
  rider_min_pay: Money;
  busy_bonus?: Money;
  busy_active?: boolean | null;
  extra_shop_pay: Money;
  day_runs_enabled: boolean;
  day_start_pay: Money;
  day_per_order: Money;
  day_min_pay: Money;
  day_min_orders: number;
  fast_paused: boolean;
  pause_reason: string | null;
  active_rider_count?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type BackendQuote = {
  zone?: BackendRef;
  distance_km?: Money;
  rider_pay_amount?: Money;
  rider_pay_breakdown?: BackendPayBreakdown;
};

type BackendList<T> =
  | T[]
  | { items?: T[] | null; has_more?: boolean | null; total?: number | null; page?: number | null; page_size?: number | null };

/* ---------- Helpers ---------- */

function num(value: Money): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function ref(value: BackendRef): NamedRef | null {
  if (!value || value.id === undefined || value.id === null) return null;
  return { id: String(value.id), name: value.name?.trim() || "Unnamed" };
}

function riderRef(value: BackendRiderRef): DeliveryRiderRef | null {
  return value?.courier_id ? requiredRider(value) : null;
}

function requiredRider(value: NonNullable<BackendRiderRef>): DeliveryRiderRef {
  return {
    courierId: value.courier_id,
    fullName: value.full_name?.trim() || "Unnamed rider",
    phoneNumber: value.phone_number ?? null,
  };
}

function asTripKind(value: string | null | undefined): TripKind {
  return value === "day" ? "day" : "combined";
}

function asFleet(value: string | null | undefined): DeliveryFleet {
  return value === "vendor" ? "vendor" : "odos";
}

function asMode(value: string | null | undefined): VendorDeliveryMode {
  return value === "odos" || value === "hybrid" ? value : "own";
}

function asRiderStatus(value: string | null | undefined): RiderStatus {
  return value === "suspended" ? "suspended" : "active";
}

function asApplicationStatus(value: string | null | undefined): RiderApplicationStatus {
  return value === "approved" || value === "rejected" ? value : "pending";
}

const ACTIONS: DeliveryAction[] = ["assign", "unassign", "cancel", "confirm_return", "report_lost", "review_trip_pay"];

function normalizeList<T>(payload: BackendList<T> | null | undefined, offset: number, limit: number) {
  if (Array.isArray(payload)) {
    return { items: payload, hasMore: false, total: payload.length };
  }
  const items = payload?.items ?? [];
  let hasMore: boolean;
  if (typeof payload?.has_more === "boolean") {
    hasMore = payload.has_more;
  } else if (typeof payload?.total === "number") {
    hasMore = offset + items.length < payload.total;
  } else {
    hasMore = items.length >= limit;
  }
  return { items, hasMore, total: typeof payload?.total === "number" ? payload.total : null };
}

type QueryValue = string | number | boolean | null | undefined;

function buildQuery(params: Record<string, QueryValue>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "" || value === "all") return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

function paging(limit: number, offset: number): Record<string, QueryValue> {
  return {
    limit,
    offset,
    page: Math.floor(offset / Math.max(1, limit)) + 1,
    page_size: limit,
  };
}

/** A page in the shape `usePaginatedAdminList` reads, plus the total when the API sends one. */
export type DeliveryPage<T> = AdminPage<T> & { total: number | null };

/* ---------- Mappers ---------- */

function mapDeliveryListItem(item: BackendDeliveryListItem): DeliveryListItem {
  return {
    id: item.id,
    orderId: item.order_id,
    orderNumber: item.order_number?.trim() || item.order_id.slice(0, 8).toUpperCase(),
    status: item.status as DeliveryStatus,
    fleet: asFleet(item.fleet),
    store: ref(item.store),
    rider: riderRef(item.rider),
    zone: ref(item.zone),
    dropoffArea: item.dropoff_area ?? null,
    distanceKm: num(item.distance_km),
    riderPayAmount: num(item.rider_pay_amount),
    createdAt: item.created_at,
    acceptedAt: item.accepted_at ?? null,
    pickedUpAt: item.picked_up_at ?? null,
    deliveredAt: item.delivered_at ?? null,
    isLate: Boolean(item.is_late),
    tripId: item.trip_id ?? null,
    tripKind: item.trip_id ? asTripKind(item.trip_kind) : null,
  };
}

function mapBreakdown(value: BackendPayBreakdown | undefined): RiderPayBreakdown | null {
  if (!value) return null;
  const tripTotal = num(value.trip_total);
  return {
    base: num(value.base),
    distance: num(value.distance),
    bonus: num(value.bonus),
    zone: value.zone ?? null,
    distanceKm: num(value.distance_km),
    trip: tripTotal === null ? null : { total: tripTotal, packages: value.packages ?? 1 },
  };
}

function mapEvent(event: BackendDeliveryEvent): DeliveryEventEntry {
  return {
    id: String(event.id),
    kind: event.kind ?? event.event ?? event.status ?? event.to_status ?? "update",
    status: event.status ?? event.to_status ?? null,
    actorRole: event.actor_role ?? event.actor_type ?? null,
    actorName: event.actor_name ?? null,
    note: event.note ?? null,
    createdAt: event.created_at ?? event.occurred_at ?? "",
  };
}

function mapOffer(offer: BackendDeliveryOffer): DeliveryOfferEntry {
  return {
    id: offer.id,
    status: offer.status,
    vendorId: offer.vendor_id ?? null,
    createdAt: offer.created_at,
    slaDeadline: offer.sla_deadline ?? null,
    claimedAt: offer.claimed_at ?? null,
    closedReason: offer.closed_reason ?? null,
    asked: offer.asked ?? null,
    askedByShop: offer.requested_by === "shop",
  };
}

/** Wrong tries before a code locks (stage-2 contract). */
export const MAX_CODE_ATTEMPTS = 5;

function firstDefined<T>(...values: Array<T | null | undefined>): T | null {
  for (const value of values) {
    if (value !== null && value !== undefined) return value;
  }
  return null;
}

/** `pickup_<key>` / `dropoff_<key>` off a flat object, if it is there. */
function prefixed(source: object | null | undefined, which: HandoverCode, key: string): unknown {
  return source ? (source as Record<string, unknown>)[`${which}_${key}`] : undefined;
}

const asNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const asString = (value: unknown) => (typeof value === "string" && value ? value : null);
const asBoolean = (value: unknown) => (typeof value === "boolean" ? value : null);

function mapCodeProof(item: BackendDeliveryDetail, which: HandoverCode): HandoverCodeProof {
  const proof = item.proof ?? null;
  const nested = proof?.[`${which}_code`] ?? proof?.[which] ?? null;
  const read = <T,>(convert: (value: unknown) => T | null, nestedKeys: string[], flatKey: string): T | null => {
    for (const key of nestedKeys) {
      const value = convert(nested ? (nested as Record<string, unknown>)[key] : undefined);
      if (value !== null) return value;
    }
    return firstDefined(convert(prefixed(proof, which, flatKey)), convert(prefixed(item, which, flatKey)));
  };
  const attemptsLeft = firstDefined(
    read(asNumber, ["attempts_left"], "attempts_left"),
    asNumber(item.code_attempts_left?.[which]),
  );
  const wrongReported = read(asNumber, ["failed_attempts", "wrong_attempts", "attempts"], "wrong_attempts");
  const locked = read(asBoolean, ["locked"], "locked");
  return {
    verifiedAt: read(asString, ["verified_at"], "verified_at"),
    wrongAttempts: wrongReported ?? (attemptsLeft !== null ? Math.max(0, MAX_CODE_ATTEMPTS - attemptsLeft) : 0),
    attemptsLeft,
    locked: locked ?? (attemptsLeft !== null ? attemptsLeft <= 0 : Boolean(nested?.locked_at)),
  };
}

function asTripReview(value: string | null | undefined) {
  return value === "pending" || value === "paid" || value === "refused" ? value : null;
}

function mapStage2(item: BackendDeliveryDetail, events: DeliveryEventEntry[]): DeliveryDetailStage2 {
  const proof = item.proof ?? {};
  const settlement = item.settlement ?? {};
  const credited = firstDefined<boolean>(settlement?.rider_credited, item.rider_credited);
  const creditedAmount = num(firstDefined<Money>(settlement?.credited_amount, settlement?.amount, settlement?.rider_credited_amount, item.rider_credited_amount));
  return {
    proof: {
      pickup: mapCodeProof(item, "pickup"),
      dropoff: mapCodeProof(item, "dropoff"),
      dropoffPhotoUrl: firstDefined<string>(proof?.dropoff_photo_url, item.dropoff_photo_url),
      dropoffPhotoAvailable: Boolean(proof?.dropoff_photo_available ?? firstDefined<string>(proof?.dropoff_photo_url, item.dropoff_photo_url)),
      dropoffPhotoAt: firstDefined<string>(proof?.dropoff_photo_at, item.dropoff_photo_at),
    },
    settlement: {
      riderCredited: Boolean(credited),
      amount: creditedAmount,
      creditedAt: firstDefined<string>(settlement?.credited_at, settlement?.rider_credited_at, item.rider_credited_at),
      failedTripReview: asTripReview(settlement?.failed_trip_review),
      failedTripAmount: num(settlement?.failed_trip_amount),
      arrivalDistanceM: settlement?.arrival_distance_m ?? null,
    },
    payMissing:
      item.pay_missing ?? settlement?.pay_missing ?? events.some((event) => event.kind === "pay_missing"),
  };
}

function mapDeliveryDetail(item: BackendDeliveryDetail): DeliveryDetail {
  const events = (item.events ?? []).map(mapEvent);
  return {
    ...mapDeliveryListItem(item),
    pickupName: item.pickup_name ?? null,
    pickupAddress: item.pickup_address ?? null,
    pickupLatitude: num(item.pickup_latitude),
    pickupLongitude: num(item.pickup_longitude),
    dropoffAddress: item.dropoff_address ?? null,
    customerName: item.customer_name ?? null,
    customerPhone: item.customer_phone ?? null,
    dropoffLatitude: num(item.dropoff_latitude),
    dropoffLongitude: num(item.dropoff_longitude),
    riderPayBreakdown: mapBreakdown(item.rider_pay_breakdown),
    failureReason: item.failure_reason ?? null,
    failureNote: item.failure_note ?? null,
    attemptCount: item.attempt_count ?? 0,
    events,
    offers: (item.offers ?? []).map(mapOffer),
    allowedActions: (item.allowed_actions ?? []).filter((action): action is DeliveryAction =>
      ACTIONS.includes(action as DeliveryAction),
    ),
    ...mapStage2(item, events),
  };
}

function mapRider(item: BackendRiderListItem): RiderListItem {
  const vendor = ref(item.vendor);
  return {
    courierId: item.courier_id,
    userId: item.user_id ?? null,
    fullName: item.full_name?.trim() || "Unnamed rider",
    phoneNumber: item.phone_number ?? null,
    fleet: item.fleet ? asFleet(item.fleet) : vendor ? "vendor" : "odos",
    vendor,
    vehicleType: item.vehicle_type ?? null,
    plateNumber: item.plate_number ?? null,
    status: asRiderStatus(item.status),
    isOnline: Boolean(item.is_online),
    locationUpdatedAt: item.location_updated_at ?? null,
    totalDeliveries: item.total_deliveries ?? 0,
    rating: num(item.rating),
    activeDeliveryId: item.active_delivery_id ?? null,
    currentLatitude: num(item.current_latitude),
    currentLongitude: num(item.current_longitude),
    joinedAt: item.joined_at ?? null,
  };
}

function mapRiderDetail(item: BackendRiderDetail): RiderDetail {
  const stats = item.stats_30d ?? {};
  return {
    ...mapRider(item),
    stats30d: {
      delivered: stats.delivered ?? 0,
      failed: stats.failed ?? 0,
      cancelled: stats.cancelled ?? 0,
      onTimeRate: stats.on_time_rate ?? null,
      avgMinutesToPickup: stats.avg_minutes_to_pickup ?? null,
      earnings: num(stats.earnings),
    },
    suspendedReason: item.suspended_reason ?? null,
    suspendedAt: item.suspended_at ?? null,
    licenceExpiresAt: item.licence_expires_at ?? null,
    applicationId: item.application_id ?? null,
    recentDeliveries: (item.recent_deliveries ?? []).map(mapDeliveryListItem),
  };
}

function mapApplication(item: BackendApplicationListItem): RiderApplicationListItem {
  return {
    id: item.id,
    userId: item.user_id ?? null,
    fullName: item.full_name?.trim() || "Unnamed applicant",
    phoneNumber: item.phone_number ?? null,
    vehicleType: item.vehicle_type ?? null,
    region: item.region ?? null,
    city: item.city ?? null,
    status: asApplicationStatus(item.status),
    submittedAt: item.submitted_at ?? null,
    vendor: ref(item.vendor),
  };
}

function mapApplicationDetail(item: BackendApplicationDetail): RiderApplicationDetail {
  const reviewer =
    item.reviewed_by_name ??
    (typeof item.reviewed_by === "string"
      ? item.reviewed_by
      : item.reviewed_by?.full_name ?? item.reviewed_by?.name ?? null);
  return {
    ...mapApplication(item),
    plateNumber: item.plate_number ?? null,
    ghanaCardNumber: item.ghana_card_number ?? null,
    licenceNumber: item.licence_number ?? null,
    licenceExpiresAt: item.licence_expires_at ?? null,
    idDocumentUrl: item.id_document_url ?? null,
    licenceDocumentUrl: item.licence_document_url ?? null,
    vehiclePhotoUrl: item.vehicle_photo_url ?? null,
    rejectionReason: item.rejection_reason ?? null,
    documents: item.documents ?? [],
    matches: (item.matches ?? []).map((match) => ({
      applicationId: match.application_id,
      fullName: match.full_name,
      status: match.status,
      same: match.same,
    })),
    reviewedAt: item.reviewed_at ?? null,
    reviewedByName: reviewer,
    courierId: item.courier_id ?? null,
  };
}

function mapVendorFleet(item: BackendVendorFleet): VendorFleetItem {
  return {
    storeId: item.store_id,
    storeName: item.store_name?.trim() || "Unnamed store",
    deliveryMode: asMode(item.delivery_mode),
    hybridFallbackMinutes: item.hybrid_fallback_minutes ?? 10,
    odosDeliverySince: item.odos_delivery_since ?? null,
    riderCount: item.rider_count ?? 0,
    ridersOnline: item.riders_online ?? 0,
    deliveries30d: item.deliveries_30d ?? 0,
    city: item.city ?? null,
  };
}

function mapZone(item: BackendZone): DeliveryZone {
  return {
    id: item.id,
    name: item.name,
    region: item.region ?? null,
    city: item.city ?? null,
    centerLatitude: num(item.center_latitude) ?? 0,
    centerLongitude: num(item.center_longitude) ?? 0,
    radiusKm: num(item.radius_km) ?? 0,
    isActive: item.is_active ?? true,
    isDefault: Boolean(item.is_default),
    riderBasePay: num(item.rider_base_pay) ?? 0,
    riderPerKm: num(item.rider_per_km) ?? 0,
    riderMinPay: num(item.rider_min_pay) ?? 0,
    busyBonus: num(item.busy_bonus) ?? 0,
    busyActive: Boolean(item.busy_active),
    extraShopPay: num(item.extra_shop_pay) ?? 0,
    dayRunsEnabled: item.day_runs_enabled,
    dayStartPay: num(item.day_start_pay) ?? 0,
    dayPerOrder: num(item.day_per_order) ?? 0,
    dayMinPay: num(item.day_min_pay) ?? 0,
    dayMinOrders: item.day_min_orders,
    fastPaused: item.fast_paused,
    pauseReason: item.pause_reason,
    activeRiderCount: item.active_rider_count ?? 0,
    createdAt: item.created_at ?? null,
    updatedAt: item.updated_at ?? null,
  };
}

/* ---------- Overview ---------- */

export async function getDeliveryOverview(token: string): Promise<DeliveryOverview> {
  const raw = await requestJson<BackendOverview>("/admin/delivery/overview", { token });
  return {
    awaitingRider: raw.awaiting_rider ?? 0,
    inProgress: raw.in_progress ?? 0,
    deliveredToday: raw.delivered_today ?? 0,
    failedToday: raw.failed_today ?? 0,
    ridersOnline: { odos: raw.riders_online?.odos ?? 0, vendor: raw.riders_online?.vendor ?? 0 },
    pendingApplications: raw.pending_applications ?? 0,
    avgMinutesToPickupToday: raw.avg_minutes_to_pickup_today ?? null,
    onTimeRate7d: raw.on_time_rate_7d ?? null,
    lateNow: raw.late_now ?? 0,
    payMissingCount: raw.pay_missing_count ?? 0,
  };
}

/* ---------- Deliveries ---------- */

export type DeliveryListFilters = {
  status?: DeliveryStatusGroup | DeliveryStatus | "all";
  fleet?: DeliveryFleet | "all";
  vendorId?: string;
  courierId?: string;
  zoneId?: string;
  /** yyyy-mm-dd */
  dateFrom?: string;
  /** yyyy-mm-dd */
  dateTo?: string;
  q?: string;
};

export async function getDeliveriesPage(
  token: string,
  filters: DeliveryListFilters,
  { limit, offset }: { limit: number; offset: number },
): Promise<DeliveryPage<DeliveryListItem>> {
  const raw = await requestJson<BackendList<BackendDeliveryListItem>>(
    `/admin/delivery/deliveries${buildQuery({
      status: filters.status,
      fleet: filters.fleet,
      vendor_id: filters.vendorId,
      courier_id: filters.courierId,
      zone_id: filters.zoneId,
      date_from: filters.dateFrom,
      date_to: filters.dateTo,
      q: filters.q?.trim(),
      ...paging(limit, offset),
    })}`,
    { token },
  );
  const page = normalizeList(raw, offset, limit);
  return { items: page.items.map(mapDeliveryListItem), has_more: page.hasMore, total: page.total };
}

export async function getDelivery(token: string, deliveryId: string): Promise<DeliveryDetail> {
  const raw = await requestJson<BackendDeliveryDetail>(
    `/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}`,
    { token },
  );
  return mapDeliveryDetail(raw);
}

export async function assignDelivery(
  token: string,
  deliveryId: string,
  input: { courierId: string; note?: string },
) {
  await requestJson<unknown>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/assign`, {
    method: "POST",
    token,
    body: JSON.stringify({ courier_id: input.courierId, note: input.note?.trim() || null }),
  });
}

/** Free riders for this delivery, the one who'd reach the store soonest first. */
export async function getRiderCandidates(token: string, deliveryId: string): Promise<RiderCandidate[]> {
  const raw = await requestJson<{
    items: Array<{
      courier_id: string;
      distance_km: number | null;
      minutes_away: number | null;
      suited: boolean;
      declined: boolean;
      recommended: boolean;
    }>;
  }>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/candidates`, { token });
  return raw.items.map((item) => ({
    courierId: item.courier_id,
    distanceKm: item.distance_km,
    minutesAway: item.minutes_away,
    suited: item.suited,
    declined: item.declined,
    recommended: item.recommended,
  }));
}

/** The store says it has an undelivered package back. `note` is who said so. */
export async function confirmReturn(token: string, deliveryId: string, note: string) {
  await requestJson<unknown>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/confirm-return`, {
    method: "POST",
    token,
    body: JSON.stringify({ note: note.trim() }),
  });
}

/** The package isn't coming back: refunds the customer, pays the rider nothing, and by default repays the store. */
export async function reportLost(token: string, deliveryId: string, input: { reason: string; suspendRider: boolean; payShop: boolean }) {
  await requestJson<unknown>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/report-lost`, {
    method: "POST",
    token,
    body: JSON.stringify({ reason: input.reason.trim(), suspend_rider: input.suspendRider, pay_shop: input.payShop }),
  });
}

export async function decideTripPay(token: string, deliveryId: string, pay: boolean) {
  await requestJson<unknown>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/trip-pay`, {
    method: "POST",
    token,
    body: JSON.stringify({ pay }),
  });
}

export async function unassignDelivery(token: string, deliveryId: string, reason: string) {
  await requestJson<unknown>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/unassign`, {
    method: "POST",
    token,
    body: JSON.stringify({ reason: reason.trim() }),
  });
}

export async function cancelDelivery(token: string, deliveryId: string, reason: string) {
  await requestJson<unknown>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/cancel`, {
    method: "POST",
    token,
    body: JSON.stringify({ reason: reason.trim() }),
  });
}

/**
 * The drop-off photo is private: the API streams it only with an admin token,
 * so it can't be an <img src>. Fetch it and hand back an object URL the caller
 * revokes when done.
 */
export async function fetchDropoffPhoto(token: string, deliveryId: string): Promise<string> {
  const response = await fetch(
    `${API_BASE_URL}/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/dropoff-photo`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) throw new Error("We couldn't load the drop-off photo.");
  return URL.createObjectURL(await response.blob());
}

/** One of an applicant's private documents, as an object URL the caller revokes. */
export async function fetchApplicationDocument(token: string, applicationId: string, kind: string) {
  const response = await fetch(
    `${API_BASE_URL}/admin/delivery/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(kind)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) throw new Error("We couldn't load this document.");
  const blob = await response.blob();
  return { url: URL.createObjectURL(blob), isImage: blob.type.startsWith("image/") };
}

/** Makes a new handover code after it locked. The holder sees the new one; the rider types it. */
export async function resetDeliveryCode(token: string, deliveryId: string, which: HandoverCode) {
  await requestJson<unknown>(`/admin/delivery/deliveries/${encodeURIComponent(deliveryId)}/reset-code`, {
    method: "POST",
    token,
    body: JSON.stringify({ which }),
  });
}

/* ---------- Trips and riders' days ---------- */

type BackendTripBoard = {
  trips: Array<{
    id: string;
    kind: string;
    status: string;
    zone: BackendRef;
    rider: BackendRiderRef;
    run_date: string | null;
    respond_by: string | null;
    distance_km: Money;
    rider_pay_amount: Money;
    created_at: string;
    packages: Array<{
      delivery_id: string;
      order_number: string | null;
      shop: string | null;
      area: string | null;
      status: string;
      pickup_stop: number;
      dropoff_stop: number;
    }>;
  }>;
  bookings: Array<{
    id: string;
    run_date: string;
    status: string;
    zone: BackendRef;
    rider: NonNullable<BackendRiderRef>;
  }>;
  waiting: Array<{ zone: string | null; date: string | null; orders: number }>;
};

/** Every live trip, plus those of the last two days; who booked which day; and paid day orders waiting. */
export async function getTripBoard(token: string): Promise<TripBoard> {
  const raw = await requestJson<BackendTripBoard>("/admin/delivery/trips", { token });
  return {
    trips: raw.trips.map((trip) => ({
      id: trip.id,
      kind: asTripKind(trip.kind),
      status: trip.status as TripStatus,
      zone: ref(trip.zone),
      rider: riderRef(trip.rider),
      runDate: trip.run_date,
      respondBy: trip.respond_by,
      distanceKm: num(trip.distance_km),
      riderPayAmount: num(trip.rider_pay_amount),
      createdAt: trip.created_at,
      packages: trip.packages.map((item) => ({
        deliveryId: item.delivery_id,
        orderNumber: item.order_number ?? item.delivery_id.slice(0, 8).toUpperCase(),
        shop: item.shop,
        area: item.area,
        status: item.status,
        pickupStop: item.pickup_stop,
        dropoffStop: item.dropoff_stop,
      })),
    })),
    bookings: raw.bookings.map((booking) => ({
      id: booking.id,
      runDate: booking.run_date,
      status: booking.status as DayBookingStatus,
      zone: ref(booking.zone),
      rider: requiredRider(booking.rider),
    })),
    waiting: raw.waiting,
  };
}

/* ---------- Riders in trouble ---------- */

type BackendRiderAlert = {
  id: string;
  kind: RiderAlert["kind"];
  status: string;
  rider: NonNullable<BackendRiderRef>;
  delivery_id: string | null;
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  rescuer: BackendRiderRef;
  created_at: string;
  closed_at: string | null;
};

/** Open alerts, danger first and then the longest waiting, followed by those closed in the last two days. */
export async function getRiderAlerts(token: string): Promise<RiderAlert[]> {
  const raw = await requestJson<BackendRiderAlert[]>("/admin/delivery/alerts", { token });
  const alerts = raw.map((alert) => ({
    id: alert.id,
    kind: alert.kind,
    isOpen: alert.status === "open",
    rider: requiredRider(alert.rider),
    deliveryId: alert.delivery_id,
    note: alert.note,
    latitude: alert.latitude,
    longitude: alert.longitude,
    rescuer: riderRef(alert.rescuer),
    createdAt: alert.created_at,
    closedAt: alert.closed_at,
  }));
  const open = alerts.filter((alert) => alert.isOpen);
  open.sort(
    (a, b) =>
      Number(b.kind === "danger") - Number(a.kind === "danger") ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  return [...open, ...alerts.filter((alert) => !alert.isOpen)];
}

/** Sends another rider to take over the packages of one who broke down. */
export async function sendRescue(token: string, alertId: string, courierId: string) {
  await requestJson<unknown>(`/admin/delivery/alerts/${encodeURIComponent(alertId)}/rescue`, {
    method: "POST",
    token,
    body: JSON.stringify({ courier_id: courierId }),
  });
}

export async function closeRiderAlert(token: string, alertId: string) {
  await requestJson<unknown>(`/admin/delivery/alerts/${encodeURIComponent(alertId)}/close`, { method: "POST", token });
}

/* ---------- Riders ---------- */

export type RiderListFilters = {
  fleet?: DeliveryFleet | "all";
  status?: RiderStatus | "all";
  online?: "true" | "false" | "all";
  vendorId?: string;
  q?: string;
};

export async function getRidersPage(
  token: string,
  filters: RiderListFilters,
  { limit, offset }: { limit: number; offset: number },
): Promise<DeliveryPage<RiderListItem>> {
  const raw = await requestJson<BackendList<BackendRiderListItem>>(
    `/admin/delivery/riders${buildQuery({
      fleet: filters.fleet,
      status: filters.status,
      online: filters.online,
      vendor_id: filters.vendorId,
      q: filters.q?.trim(),
      ...paging(limit, offset),
    })}`,
    { token },
  );
  const page = normalizeList(raw, offset, limit);
  return { items: page.items.map(mapRider), has_more: page.hasMore, total: page.total };
}

export async function getRider(token: string, courierId: string): Promise<RiderDetail> {
  const raw = await requestJson<BackendRiderDetail>(
    `/admin/delivery/riders/${encodeURIComponent(courierId)}`,
    { token },
  );
  return mapRiderDetail(raw);
}

export async function suspendRider(token: string, courierId: string, reason: string) {
  await requestJson<unknown>(`/admin/delivery/riders/${encodeURIComponent(courierId)}/suspend`, {
    method: "POST",
    token,
    body: JSON.stringify({ reason: reason.trim() }),
  });
}

export async function reinstateRider(token: string, courierId: string) {
  await requestJson<unknown>(`/admin/delivery/riders/${encodeURIComponent(courierId)}/reinstate`, {
    method: "POST",
    token,
  });
}

/* ---------- Applications ---------- */

export type ApplicationListFilters = {
  /** The API defaults to pending when this is left out. */
  status?: RiderApplicationStatus;
  q?: string;
};

export async function getRiderApplicationsPage(
  token: string,
  filters: ApplicationListFilters,
  { limit, offset }: { limit: number; offset: number },
): Promise<DeliveryPage<RiderApplicationListItem>> {
  const raw = await requestJson<BackendList<BackendApplicationListItem>>(
    `/admin/delivery/applications${buildQuery({
      status: filters.status,
      q: filters.q?.trim(),
      ...paging(limit, offset),
    })}`,
    { token },
  );
  const page = normalizeList(raw, offset, limit);
  return { items: page.items.map(mapApplication), has_more: page.hasMore, total: page.total };
}

export async function getRiderApplication(token: string, applicationId: string): Promise<RiderApplicationDetail> {
  const raw = await requestJson<BackendApplicationDetail>(
    `/admin/delivery/applications/${encodeURIComponent(applicationId)}`,
    { token },
  );
  return mapApplicationDetail(raw);
}

export async function approveRiderApplication(token: string, applicationId: string) {
  await requestJson<unknown>(`/admin/delivery/applications/${encodeURIComponent(applicationId)}/approve`, {
    method: "POST",
    token,
  });
}

export async function rejectRiderApplication(token: string, applicationId: string, reason: string) {
  await requestJson<unknown>(`/admin/delivery/applications/${encodeURIComponent(applicationId)}/reject`, {
    method: "POST",
    token,
    body: JSON.stringify({ reason: reason.trim() }),
  });
}

/* ---------- Vendor fleets ---------- */

export type VendorFleetFilters = {
  mode?: VendorDeliveryMode | "all";
  q?: string;
};

export async function getVendorFleetsPage(
  token: string,
  filters: VendorFleetFilters,
  { limit, offset }: { limit: number; offset: number },
): Promise<DeliveryPage<VendorFleetItem>> {
  const raw = await requestJson<BackendList<BackendVendorFleet>>(
    `/admin/delivery/vendors${buildQuery({ mode: filters.mode, q: filters.q?.trim(), ...paging(limit, offset) })}`,
    { token },
  );
  const page = normalizeList(raw, offset, limit);
  return { items: page.items.map(mapVendorFleet), has_more: page.hasMore, total: page.total };
}

export async function updateVendorFleet(
  token: string,
  storeId: string,
  input: { deliveryMode?: VendorDeliveryMode; hybridFallbackMinutes?: number },
) {
  await requestJson<unknown>(`/admin/delivery/vendors/${encodeURIComponent(storeId)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({
      ...(input.deliveryMode ? { delivery_mode: input.deliveryMode } : {}),
      ...(input.hybridFallbackMinutes !== undefined
        ? { hybrid_fallback_minutes: input.hybridFallbackMinutes }
        : {}),
    }),
  });
}

/* ---------- Zones & pricing ---------- */

export async function getDeliveryZones(token: string): Promise<DeliveryZone[]> {
  const raw = await requestJson<BackendList<BackendZone>>("/admin/delivery/zones", { token });
  const items = Array.isArray(raw) ? raw : raw?.items ?? [];
  return items.map(mapZone);
}

function zoneBody(input: Partial<DeliveryZoneInput>) {
  const body: Record<string, unknown> = {};
  if (input.name !== undefined) body.name = input.name.trim();
  if (input.region !== undefined) body.region = input.region.trim();
  if (input.city !== undefined) body.city = input.city.trim();
  if (input.centerLatitude !== undefined) body.center_latitude = input.centerLatitude;
  if (input.centerLongitude !== undefined) body.center_longitude = input.centerLongitude;
  if (input.radiusKm !== undefined) body.radius_km = input.radiusKm;
  if (input.isActive !== undefined) body.is_active = input.isActive;
  if (input.isDefault !== undefined) body.is_default = input.isDefault;
  if (input.riderBasePay !== undefined) body.rider_base_pay = input.riderBasePay;
  if (input.riderPerKm !== undefined) body.rider_per_km = input.riderPerKm;
  if (input.riderMinPay !== undefined) body.rider_min_pay = input.riderMinPay;
  if (input.busyBonus !== undefined) body.busy_bonus = input.busyBonus;
  if (input.busyActive !== undefined) body.busy_active = input.busyActive;
  if (input.extraShopPay !== undefined) body.extra_shop_pay = input.extraShopPay;
  if (input.dayRunsEnabled !== undefined) body.day_runs_enabled = input.dayRunsEnabled;
  if (input.dayStartPay !== undefined) body.day_start_pay = input.dayStartPay;
  if (input.dayPerOrder !== undefined) body.day_per_order = input.dayPerOrder;
  if (input.dayMinPay !== undefined) body.day_min_pay = input.dayMinPay;
  if (input.dayMinOrders !== undefined) body.day_min_orders = input.dayMinOrders;
  if (input.fastPaused !== undefined) body.fast_paused = input.fastPaused;
  if (input.pauseReason !== undefined) body.pause_reason = input.pauseReason.trim();
  return body;
}

/** A new zone never starts paused, so the form doesn't ask. */
export type NewDeliveryZone = Omit<DeliveryZoneInput, "fastPaused" | "pauseReason">;

export async function createDeliveryZone(token: string, input: NewDeliveryZone): Promise<DeliveryZone> {
  const raw = await requestJson<BackendZone>("/admin/delivery/zones", {
    method: "POST",
    token,
    body: JSON.stringify(zoneBody(input)),
  });
  return mapZone(raw);
}

export async function updateDeliveryZone(
  token: string,
  zoneId: string,
  input: Partial<DeliveryZoneInput>,
): Promise<DeliveryZone | null> {
  const raw = await requestJson<BackendZone | undefined>(`/admin/delivery/zones/${encodeURIComponent(zoneId)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(zoneBody(input)),
  });
  return raw && typeof raw === "object" && "id" in raw ? mapZone(raw) : null;
}

/** Deactivates the zone. The backend never deletes a zone a delivery points at. */
export async function deactivateDeliveryZone(token: string, zoneId: string) {
  await requestJson<unknown>(`/admin/delivery/zones/${encodeURIComponent(zoneId)}`, {
    method: "DELETE",
    token,
  });
}

export async function quoteDeliveryPay(
  token: string,
  input: { pickupLatitude: number; pickupLongitude: number; dropoffLatitude: number; dropoffLongitude: number },
): Promise<DeliveryQuote> {
  const raw = await requestJson<BackendQuote>("/admin/delivery/zones/quote", {
    method: "POST",
    token,
    body: JSON.stringify({
      pickup_latitude: input.pickupLatitude,
      pickup_longitude: input.pickupLongitude,
      dropoff_latitude: input.dropoffLatitude,
      dropoff_longitude: input.dropoffLongitude,
    }),
  });
  return {
    zone: ref(raw.zone),
    distanceKm: num(raw.distance_km),
    riderPayAmount: num(raw.rider_pay_amount),
    riderPayBreakdown: mapBreakdown(raw.rider_pay_breakdown),
  };
}

/* ---------- Rider payouts ---------- */

/**
 * Riders cashing out their ODOS wallet to mobile money
 * (`/admin/delivery/payouts`). Mirrors the vendor withdrawal queue: approve or
 * reject, then send the money by hand and record the MoMo reference.
 */

type BackendRiderPayout = {
  id: string;
  courier_id?: string | null;
  rider?: BackendRiderRef;
  rider_name?: string | null;
  full_name?: string | null;
  rider_phone?: string | null;
  phone_number?: string | null;
  amount: Money;
  momo_number?: string | null;
  momo_number_masked?: string | null;
  payout_account_number?: string | null;
  network?: string | null;
  payout_provider?: string | null;
  status?: string | null;
  note?: string | null;
  rejection_reason?: string | null;
  reason?: string | null;
  admin_note?: string | null;
  reference?: string | null;
  paid_reference?: string | null;
  paid_from_ending?: string | null;
  you_pay?: boolean;
  requested_at?: string | null;
  created_at?: string | null;
  reviewed_at?: string | null;
  reviewed_by_name?: string | null;
  paid_at?: string | null;
  wallet_available_balance?: Money;
  rider_suspended_reason?: string | null;
};

const NETWORKS: MomoNetwork[] = ["mtn", "telecel", "airteltigo"];

function asNetwork(value: string | null | undefined): MomoNetwork | null {
  const key = (value ?? "").trim().toLowerCase().replace(/[\s_-]/g, "");
  if (key === "vodafone") return "telecel";
  if (key === "airtel" || key === "tigo") return "airteltigo";
  return NETWORKS.includes(key as MomoNetwork) ? (key as MomoNetwork) : null;
}

function asPayoutStatus(value: string | null | undefined): RiderPayoutStatus {
  return value === "approved" || value === "paid" || value === "rejected" ? value : "pending";
}

function mapRiderPayout(item: BackendRiderPayout): RiderPayout {
  const status = asPayoutStatus(item.status);
  const networkRaw = item.network ?? item.payout_provider ?? null;
  return {
    id: item.id,
    courierId: item.rider?.courier_id ?? item.courier_id ?? null,
    riderName: item.rider?.full_name?.trim() || item.rider_name?.trim() || item.full_name?.trim() || "Unnamed rider",
    riderPhone: item.rider?.phone_number ?? item.rider_phone ?? item.phone_number ?? null,
    riderSuspendedReason: item.rider_suspended_reason ?? null,
    amount: num(item.amount) ?? 0,
    momoNumber: item.momo_number ?? item.momo_number_masked ?? item.payout_account_number ?? null,
    network: asNetwork(networkRaw),
    networkRaw,
    status,
    note: item.note ?? null,
    rejectionReason:
      item.rejection_reason ?? item.reason ?? (status === "rejected" ? item.admin_note ?? null : null),
    paidReference: item.paid_reference ?? item.reference ?? (status === "paid" ? item.admin_note ?? null : null),
    paidFromEnding: item.paid_from_ending ?? null,
    youPay: item.you_pay ?? false,
    requestedAt: item.requested_at ?? item.created_at ?? "",
    reviewedAt: item.reviewed_at ?? null,
    reviewedByName: item.reviewed_by_name ?? null,
    paidAt: item.paid_at ?? null,
    walletAvailableBalance: num(item.wallet_available_balance),
  };
}

export async function getRiderPayoutsPage(
  token: string,
  filters: { status: RiderPayoutStatus },
  { limit, offset }: { limit: number; offset: number },
): Promise<DeliveryPage<RiderPayout>> {
  const raw = await requestJson<BackendList<BackendRiderPayout>>(
    `/admin/delivery/payouts${buildQuery({ status: filters.status, ...paging(limit, offset) })}`,
    { token },
  );
  const page = normalizeList(raw, offset, limit);
  return { items: page.items.map(mapRiderPayout), has_more: page.hasMore, total: page.total };
}

/** How many payouts wait for a decision. Null when the API didn't send a total. */
export async function getPendingRiderPayoutCount(token: string): Promise<number | null> {
  const page = await getRiderPayoutsPage(token, { status: "pending" }, { limit: 1, offset: 0 });
  return page.total ?? (page.items.length ? null : 0);
}

async function payoutAction(token: string, payoutId: string, action: string, body?: Record<string, unknown>) {
  const raw = await requestJson<BackendRiderPayout | undefined>(
    `/admin/delivery/payouts/${encodeURIComponent(payoutId)}/${action}`,
    { method: "POST", token, ...(body ? { body: JSON.stringify(body) } : {}) },
  );
  return raw && typeof raw === "object" && "id" in raw ? mapRiderPayout(raw) : null;
}

/** `note` is required by the API while the rider is suspended. */
export function approveRiderPayout(token: string, payoutId: string, note?: string) {
  return payoutAction(token, payoutId, "approve", note?.trim() ? { note: note.trim() } : undefined);
}

export function rejectRiderPayout(token: string, payoutId: string, reason: string) {
  return payoutAction(token, payoutId, "reject", { reason: reason.trim() });
}

export function markRiderPayoutPaid(token: string, payoutId: string, reference: string) {
  return payoutAction(token, payoutId, "mark-paid", { reference: reference.trim() });
}

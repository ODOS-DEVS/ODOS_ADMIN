import { requestJson } from "@/api/client";
import type {
  DeliveryAction,
  DeliveryDetail,
  DeliveryEventEntry,
  DeliveryFleet,
  DeliveryListItem,
  DeliveryOfferEntry,
  DeliveryOverview,
  DeliveryQuote,
  DeliveryStatus,
  DeliveryStatusGroup,
  DeliveryZone,
  DeliveryZoneInput,
  NamedRef,
  RiderApplicationDetail,
  RiderApplicationListItem,
  RiderApplicationStatus,
  RiderDetail,
  RiderListItem,
  RiderPayBreakdown,
  RiderStatus,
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
};

type BackendPayBreakdown = {
  base?: Money;
  distance?: Money;
  bonus?: Money;
  zone?: string | null;
  distance_km?: Money;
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
};

type BackendDeliveryDetail = BackendDeliveryListItem & {
  pickup_name?: string | null;
  pickup_address?: string | null;
  pickup_latitude?: Money;
  pickup_longitude?: Money;
  dropoff_address?: string | null;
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
  current_latitude?: Money;
  current_longitude?: Money;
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

const ACTIONS: DeliveryAction[] = ["assign", "unassign", "cancel"];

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
    rider: item.rider?.courier_id
      ? {
          courierId: item.rider.courier_id,
          fullName: item.rider.full_name?.trim() || "Unnamed rider",
          phoneNumber: item.rider.phone_number ?? null,
        }
      : null,
    zone: ref(item.zone),
    dropoffArea: item.dropoff_area ?? null,
    distanceKm: num(item.distance_km),
    riderPayAmount: num(item.rider_pay_amount),
    createdAt: item.created_at,
    acceptedAt: item.accepted_at ?? null,
    pickedUpAt: item.picked_up_at ?? null,
    deliveredAt: item.delivered_at ?? null,
    isLate: Boolean(item.is_late),
  };
}

function mapBreakdown(value: BackendPayBreakdown | undefined): RiderPayBreakdown | null {
  if (!value) return null;
  return {
    base: num(value.base),
    distance: num(value.distance),
    bonus: num(value.bonus),
    zone: value.zone ?? null,
    distanceKm: num(value.distance_km),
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
  };
}

function mapDeliveryDetail(item: BackendDeliveryDetail): DeliveryDetail {
  return {
    ...mapDeliveryListItem(item),
    pickupName: item.pickup_name ?? null,
    pickupAddress: item.pickup_address ?? null,
    pickupLatitude: num(item.pickup_latitude),
    pickupLongitude: num(item.pickup_longitude),
    dropoffAddress: item.dropoff_address ?? null,
    dropoffLatitude: num(item.dropoff_latitude),
    dropoffLongitude: num(item.dropoff_longitude),
    riderPayBreakdown: mapBreakdown(item.rider_pay_breakdown),
    failureReason: item.failure_reason ?? null,
    failureNote: item.failure_note ?? null,
    attemptCount: item.attempt_count ?? 0,
    events: (item.events ?? []).map(mapEvent),
    offers: (item.offers ?? []).map(mapOffer),
    allowedActions: (item.allowed_actions ?? []).filter((action): action is DeliveryAction =>
      ACTIONS.includes(action as DeliveryAction),
    ),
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
    currentLatitude: num(item.current_latitude),
    currentLongitude: num(item.current_longitude),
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
  return body;
}

export async function createDeliveryZone(token: string, input: DeliveryZoneInput): Promise<DeliveryZone> {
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

/**
 * The admin's view of ODOS delivery: deliveries, riders, rider applications,
 * vendor fleets and pay zones.
 *
 * These are the camelCase domain shapes the pages use. The wire shapes (snake
 * case, money as decimal strings) live in `@/api/deliveryAdminApi`, which is
 * the one place to reconcile with the backend if a field name moves.
 */

export type DeliveryStatus =
  | "pending_assignment"
  | "offered"
  | "accepted"
  | "en_route_to_pickup"
  | "arrived_at_pickup"
  | "pickup_verification"
  | "picked_up"
  | "en_route_to_customer"
  | "arrived_at_customer"
  | "delivery_verification"
  | "delivered"
  | "customer_unavailable"
  | "delivery_failed"
  | "return_required"
  | "returning_to_vendor"
  | "returned"
  | "cancelled"
  | "disputed";

/** The status groups the deliveries list filters by (server-side). */
export type DeliveryStatusGroup = "awaiting" | "active" | "delivered" | "problem" | "cancelled";

/** Who is meant to carry a delivery: ODOS's own riders or the store's. */
export type DeliveryFleet = "odos" | "vendor";

/** How a store gets its orders delivered. */
export type VendorDeliveryMode = "own" | "odos" | "hybrid";

export type RiderStatus = "active" | "suspended";

export type RiderApplicationStatus = "pending" | "approved" | "rejected";

export type DeliveryAction = "assign" | "unassign" | "cancel" | "confirm_return" | "report_lost" | "review_trip_pay";

export type NamedRef = { id: string; name: string };

export type DeliveryRiderRef = {
  courierId: string;
  fullName: string;
  phoneNumber: string | null;
};

export type DeliveryOverview = {
  awaitingRider: number;
  /** Delivered deliveries whose rider got no pay because no zone covered them. */
  payMissingCount: number;
  inProgress: number;
  deliveredToday: number;
  failedToday: number;
  ridersOnline: { odos: number; vendor: number };
  pendingApplications: number;
  avgMinutesToPickupToday: number | null;
  /** 0–1 or 0–100 depending on the backend; read it through `formatRate`. */
  onTimeRate7d: number | null;
  lateNow: number;
};

export type DeliveryListItem = {
  id: string;
  orderId: string;
  orderNumber: string;
  status: DeliveryStatus;
  fleet: DeliveryFleet;
  store: NamedRef | null;
  rider: DeliveryRiderRef | null;
  zone: NamedRef | null;
  dropoffArea: string | null;
  distanceKm: number | null;
  riderPayAmount: number | null;
  createdAt: string;
  acceptedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  isLate: boolean;
  /** Set when one rider carries it together with other packages. */
  tripId: string | null;
  tripKind: TripKind | null;
};

/** Several stores on one order, or a rider's whole day of orders. */
export type TripKind = "combined" | "day";

export type TripStatus = "waiting" | "offered" | "active" | "done" | "cancelled";

export type TripPackage = {
  deliveryId: string;
  orderNumber: string;
  shop: string | null;
  area: string | null;
  status: string;
  /** Places in the route, from 0. Packages with the same number share a stop. */
  pickupStop: number;
  dropoffStop: number;
};

export type DeliveryTrip = {
  id: string;
  kind: TripKind;
  status: TripStatus;
  zone: NamedRef | null;
  /** For a day that is still being offered, the rider who was asked. */
  rider: DeliveryRiderRef | null;
  runDate: string | null;
  respondBy: string | null;
  distanceKm: number | null;
  riderPayAmount: number | null;
  createdAt: string;
  packages: TripPackage[];
};

export type DayBookingStatus = "booked" | "running" | "no_run";

export type DayBooking = {
  id: string;
  runDate: string;
  status: DayBookingStatus;
  zone: NamedRef | null;
  rider: DeliveryRiderRef;
};

export type WaitingDayOrders = { zone: string | null; date: string | null; orders: number };

export type TripBoard = { trips: DeliveryTrip[]; bookings: DayBooking[]; waiting: WaitingDayOrders[] };

/** A rider asking ODOS for help. */
export type RiderAlert = {
  id: string;
  kind: "danger" | "breakdown";
  isOpen: boolean;
  rider: DeliveryRiderRef;
  deliveryId: string | null;
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  /** The rider ODOS sent to take over, on a breakdown. */
  rescuer: DeliveryRiderRef | null;
  createdAt: string;
  closedAt: string | null;
};

export type RiderPayBreakdown = {
  base: number | null;
  distance: number | null;
  bonus: number | null;
  zone: string | null;
  distanceKm: number | null;
  /** Set when the pay is this package's share of a whole trip's. */
  trip: { total: number; packages: number } | null;
};

export type DeliveryEventEntry = {
  id: string;
  kind: string;
  status: string | null;
  actorRole: string | null;
  actorName: string | null;
  note: string | null;
  createdAt: string;
};

export type DeliveryOfferEntry = {
  id: string;
  status: string;
  /** Set when the offer was scoped to one store's riders; null is the ODOS pool. */
  vendorId: string | null;
  createdAt: string;
  slaDeadline: string | null;
  claimedAt: string | null;
  closedReason: string | null;
  /** How many riders were asked; null when it was open to all of them. */
  asked: number | null;
  /** The shop asked for one particular rider. */
  askedByShop: boolean;
};

/** A free rider for one delivery, as the matching ranks them. */
export type RiderCandidate = {
  courierId: string;
  distanceKm: number | null;
  minutesAway: number | null;
  /** Their vehicle suits a trip this long. */
  suited: boolean;
  /** Turned this delivery down, or handed it back. */
  declined: boolean;
  recommended: boolean;
};

export type DeliveryDetail = DeliveryListItem & {
  pickupName: string | null;
  pickupAddress: string | null;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  /** Null when the API withheld it for lack of the customer-details permission. */
  dropoffAddress: string | null;
  customerName: string | null;
  customerPhone: string | null;
  dropoffLatitude: number | null;
  dropoffLongitude: number | null;
  riderPayBreakdown: RiderPayBreakdown | null;
  failureReason: string | null;
  failureNote: string | null;
  attemptCount: number;
  events: DeliveryEventEntry[];
  offers: DeliveryOfferEntry[];
  allowedActions: DeliveryAction[];
} & DeliveryDetailStage2;

export type RiderListItem = {
  courierId: string;
  userId: string | null;
  fullName: string;
  phoneNumber: string | null;
  fleet: DeliveryFleet;
  vendor: NamedRef | null;
  vehicleType: string | null;
  plateNumber: string | null;
  status: RiderStatus;
  isOnline: boolean;
  locationUpdatedAt: string | null;
  currentLatitude: number | null;
  currentLongitude: number | null;
  totalDeliveries: number;
  rating: number | null;
  activeDeliveryId: string | null;
  joinedAt: string | null;
};

export type RiderStats30d = {
  delivered: number;
  failed: number;
  cancelled: number;
  onTimeRate: number | null;
  avgMinutesToPickup: number | null;
  earnings: number | null;
};

export type RiderDetail = RiderListItem & {
  stats30d: RiderStats30d;
  suspendedReason: string | null;
  suspendedAt: string | null;
  licenceExpiresAt: string | null;
  applicationId: string | null;
  recentDeliveries: DeliveryListItem[];
};

export type RiderApplicationListItem = {
  id: string;
  userId: string | null;
  fullName: string;
  phoneNumber: string | null;
  vehicleType: string | null;
  region: string | null;
  city: string | null;
  status: RiderApplicationStatus;
  submittedAt: string | null;
  /** Set when a store invited this rider; they join that store's fleet. */
  vendor: NamedRef | null;
};

export type RiderApplicationDetail = RiderApplicationListItem & {
  plateNumber: string | null;
  ghanaCardNumber: string | null;
  licenceNumber: string | null;
  licenceExpiresAt: string | null;
  /** Document links are only sent to admins who can manage riders. */
  idDocumentUrl: string | null;
  licenceDocumentUrl: string | null;
  vehiclePhotoUrl: string | null;
  rejectionReason: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  courierId: string | null;
  /** Kinds of private document on file, fetched one by one with the admin's sign-in. */
  documents: string[];
  matches: ApplicationMatch[];
};

/** Another rider account with one of the same details. */
export type ApplicationMatch = {
  applicationId: string;
  fullName: string;
  status: string;
  same: string[];
};

export type VendorFleetItem = {
  storeId: string;
  storeName: string;
  deliveryMode: VendorDeliveryMode;
  hybridFallbackMinutes: number;
  odosDeliverySince: string | null;
  riderCount: number;
  ridersOnline: number;
  deliveries30d: number;
  city: string | null;
};

export type DeliveryZone = {
  id: string;
  name: string;
  region: string | null;
  city: string | null;
  centerLatitude: number;
  centerLongitude: number;
  radiusKm: number;
  isActive: boolean;
  isDefault: boolean;
  riderBasePay: number;
  riderPerKm: number;
  riderMinPay: number;
  busyBonus: number;
  busyActive: boolean;
  extraShopPay: number;
  dayRunsEnabled: boolean;
  dayStartPay: number;
  dayPerOrder: number;
  dayMinPay: number;
  dayMinOrders: number;
  fastPaused: boolean;
  /** Shown to shoppers while fast deliveries are paused. */
  pauseReason: string | null;
  activeRiderCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};

/** What the zone form sends. Money is kept as the typed string so nothing is lost to floats. */
export type DeliveryZoneInput = {
  name: string;
  region: string;
  city: string;
  centerLatitude: number;
  centerLongitude: number;
  radiusKm: string;
  isActive: boolean;
  isDefault: boolean;
  riderBasePay: string;
  riderPerKm: string;
  riderMinPay: string;
  busyBonus: string;
  busyActive: boolean;
  extraShopPay: string;
  dayRunsEnabled: boolean;
  dayStartPay: string;
  dayPerOrder: string;
  dayMinPay: string;
  dayMinOrders: number;
  fastPaused: boolean;
  pauseReason: string;
};

export type DeliveryQuote = {
  zone: NamedRef | null;
  distanceKm: number | null;
  riderPayAmount: number | null;
  riderPayBreakdown: RiderPayBreakdown | null;
};

/* ---------- Stage 2: handover codes, settlement, rider payouts ---------- */

/** Which of a delivery's two handover codes: the store's or the customer's. */
export type HandoverCode = "pickup" | "dropoff";

/** How one handover code has gone: wrong tries, whether it locked, when it was accepted. */
export type HandoverCodeProof = {
  /** When the rider typed the right code. Null until then. */
  verifiedAt: string | null;
  wrongAttempts: number;
  /** Null when the API didn't say. */
  attemptsLeft: number | null;
  locked: boolean;
};

export type DeliveryProof = {
  pickup: HandoverCodeProof;
  dropoff: HandoverCodeProof;
  /** Photo the rider took when the customer couldn't be reached. */
  dropoffPhotoUrl: string | null;
  dropoffPhotoAvailable: boolean;
  dropoffPhotoAt: string | null;
};

export type DeliverySettlement = {
  /** True once the rider's ODOS wallet has been credited for this delivery. */
  riderCredited: boolean;
  /** What was credited, when it was. */
  amount: number | null;
  creditedAt: string | null;
  /** Pay for a trip the customer missed: waiting for a decision, or decided. */
  failedTripReview: "pending" | "paid" | "refused" | null;
  failedTripAmount: number | null;
  /** How far the rider's phone was from the customer's pin when they said they'd arrived. */
  arrivalDistanceM: number | null;
};

export type DeliveryDetailStage2 = {
  proof: DeliveryProof;
  settlement: DeliverySettlement;
  /** No pay zone covered this delivery, so the rider got nothing for it. */
  payMissing: boolean;
};

export type RiderPayoutStatus = "pending" | "approved" | "paid" | "rejected";

export type MomoNetwork = "mtn" | "telecel" | "airteltigo";

export type RiderPayout = {
  id: string;
  courierId: string | null;
  riderName: string;
  riderPhone: string | null;
  /** Set when the rider is suspended. */
  riderSuspendedReason: string | null;
  amount: number;
  momoNumber: string | null;
  /** Null when the API sent a network this admin doesn't know. */
  network: MomoNetwork | null;
  networkRaw: string | null;
  status: RiderPayoutStatus;
  note: string | null;
  rejectionReason: string | null;
  paidReference: string | null;
  /** Last digits of the number it was sent from. */
  paidFromEnding: string | null;
  /** Whether you are the one who pays this. */
  youPay: boolean;
  requestedAt: string;
  reviewedAt: string | null;
  reviewedByName: string | null;
  paidAt: string | null;
  /** The rider's wallet when the list was loaded, if the API sends it. */
  walletAvailableBalance: number | null;
};

import { createPaginatedAdminApi } from "@/api/createPaginatedAdminApi";
import { requestJson } from "@/api/client";

/* ---------- Domain ---------- */

export type ServiceCategory = {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  icon?: string | null;
  imageUrl?: string | null;
  parentId?: string | null;
  sortOrder: number;
  isActive: boolean;
};

/** The five states an admin may set. `rejected` requires a reason the provider can act on. */
export const SERVICE_LISTING_STATUSES = ["pending_review", "active", "paused", "rejected", "archived"] as const;
export type ServiceListingStatus = (typeof SERVICE_LISTING_STATUSES)[number];

/**
 * Where a provider application can stand.
 *
 * `changes_requested` is open and waiting on the vendor; `pending` is open and
 * waiting on us. Keeping them apart is what lets the queue show the work
 * separately from the stores that have already been answered.
 */
export const PROVIDER_VERIFICATIONS = [
  "unverified",
  "pending",
  "changes_requested",
  "verified",
] as const;
export type ProviderVerification = (typeof PROVIDER_VERIFICATIONS)[number];

export type ServiceListing = {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  storeId: string;
  categoryId?: string | null;
  status: string;
  pricingModel: string;
  bookingType: string;
  basePrice: number;
  /**
   * The lowest price actually on sale: the cheapest active package where
   * there is a menu, the base price otherwise.
   *
   * The table showed `basePrice`, so PGL read GH₵1,000 against a storefront
   * advertising GH₵1,500 — an operator moderating the listing saw a different
   * price from the customer looking at it.
   */
  fromPrice: number | null;
  currency: string;
  durationMinutes?: number | null;
  rating?: number | null;
  reviewCount: number;
  bookingCount: number;
  imageUrl?: string | null;
  serviceAreas?: string[] | null;
};

export type ServiceBooking = {
  id: string;
  bookingNumber: string;
  serviceId: string;
  storeId: string;
  status: string;
  scheduledStartAt?: string | null;
  currency: string;
  totalAmount: number;
  amountPaid: number;
  paymentStatus: string;
  /**
   * Who, what, and when they asked for.
   *
   * The table showed a booking number, an amount and "Not scheduled" — an
   * operator investigating a complaint could not tell which customer or which
   * service a row was, and "Not scheduled" was wrong besides: a by-request
   * booking has no slot, but the customer did name a day.
   */
  customerName?: string | null;
  serviceTitle?: string | null;
  packageTitle?: string | null;
  preferredDate?: string | null;
  preferredTimeWindow?: string | null;
  /** The enquiry this booking was raised from, when it was quoted. */
  quotationReference?: string | null;
};

/** Readable labels for `preferredTimeWindow`. */
export const TIME_WINDOW_LABELS: Record<string, string> = {
  any: "Any time",
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

/** Counts an operator acts on, straight from `services_marketplace_overview`. */
export type ServicesOverview = {
  windowDays: number;
  providers: number;
  providersAwaitingVerification: number;
  listingsPendingReview: number;
  listingsLive: number;
  openDisputes: number;
  bookingsAwaitingRelease: number;
  amountHeldInEscrow: number;
  bookingsInWindow: number;
  grossCollectedInWindow: number;
  commissionInWindow: number;
  openQuotations: number;
  averageServiceRating?: number | null;
};

/* ---------- Wire ---------- */

type BackendCategory = {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  icon?: string | null;
  image_url?: string | null;
  parent_id?: string | null;
  sort_order?: number;
  /** Added to ServiceCategoryRead for this screen; older deployments omit it, hence optional. */
  is_active?: boolean;
};

type BackendListing = {
  id: string;
  slug: string;
  title: string;
  summary?: string | null;
  store_id: string;
  category_id?: string | null;
  status: string;
  pricing_model: string;
  booking_type: string;
  base_price: number;
  currency: string;
  duration_minutes?: number | null;
  rating?: number | null;
  review_count?: number;
  booking_count?: number;
  image_url?: string | null;
  service_areas?: string[] | null;
  from_price?: number | null;
};

type BackendBooking = {
  id: string;
  booking_number: string;
  service_id: string;
  store_id: string;
  status: string;
  scheduled_start_at?: string | null;
  currency: string;
  total_amount: number;
  amount_paid: number;
  payment_status: string;
  customer_name?: string | null;
  service_title?: string | null;
  package_title?: string | null;
  preferred_date?: string | null;
  preferred_time_window?: string | null;
  quotation_reference?: string | null;
};

type BackendOverview = {
  window_days: number;
  providers: number;
  providers_awaiting_verification: number;
  listings_pending_review: number;
  listings_live: number;
  open_disputes: number;
  bookings_awaiting_release: number;
  amount_held_in_escrow: number;
  bookings_in_window: number;
  gross_collected_in_window: number;
  commission_in_window: number;
  open_quotations: number;
  average_service_rating?: number | null;
};

function mapCategory(row: BackendCategory): ServiceCategory {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    description: row.description,
    icon: row.icon,
    imageUrl: row.image_url,
    parentId: row.parent_id,
    sortOrder: row.sort_order ?? 0,
    isActive: row.is_active ?? true,
  };
}

function mapListing(row: BackendListing): ServiceListing {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    storeId: row.store_id,
    categoryId: row.category_id,
    status: row.status,
    pricingModel: row.pricing_model,
    bookingType: row.booking_type,
    basePrice: row.base_price,
    fromPrice: row.from_price ?? null,
    currency: row.currency,
    durationMinutes: row.duration_minutes,
    rating: row.rating,
    reviewCount: row.review_count ?? 0,
    bookingCount: row.booking_count ?? 0,
    imageUrl: row.image_url,
    serviceAreas: row.service_areas,
  };
}

function mapBooking(row: BackendBooking): ServiceBooking {
  return {
    id: row.id,
    bookingNumber: row.booking_number,
    serviceId: row.service_id,
    storeId: row.store_id,
    status: row.status,
    scheduledStartAt: row.scheduled_start_at,
    currency: row.currency,
    totalAmount: row.total_amount,
    amountPaid: row.amount_paid,
    paymentStatus: row.payment_status,
    customerName: row.customer_name ?? null,
    serviceTitle: row.service_title ?? null,
    packageTitle: row.package_title ?? null,
    preferredDate: row.preferred_date ?? null,
    preferredTimeWindow: row.preferred_time_window ?? null,
    quotationReference: row.quotation_reference ?? null,
  };
}

/* ---------- Calls ---------- */

const listingsApi = createPaginatedAdminApi<BackendListing, ServiceListing>({
  path: "/admin/services/listings",
  mapItem: mapListing,
});
export const getServiceListingsPage = listingsApi.getPage;

const bookingsApi = createPaginatedAdminApi<BackendBooking, ServiceBooking>({
  path: "/admin/services/bookings",
  mapItem: mapBooking,
});
export const getServiceBookingsPage = bookingsApi.getPage;

export async function getServicesOverview(token: string, windowDays = 30): Promise<ServicesOverview> {
  const row = await requestJson<BackendOverview>(`/admin/services/overview?window_days=${windowDays}`, { token });
  return {
    windowDays: row.window_days,
    providers: row.providers,
    providersAwaitingVerification: row.providers_awaiting_verification,
    listingsPendingReview: row.listings_pending_review,
    listingsLive: row.listings_live,
    openDisputes: row.open_disputes,
    bookingsAwaitingRelease: row.bookings_awaiting_release,
    amountHeldInEscrow: row.amount_held_in_escrow,
    bookingsInWindow: row.bookings_in_window,
    grossCollectedInWindow: row.gross_collected_in_window,
    commissionInWindow: row.commission_in_window,
    openQuotations: row.open_quotations,
    averageServiceRating: row.average_service_rating,
  };
}

export async function getServiceCategories(token: string): Promise<ServiceCategory[]> {
  const rows = await requestJson<BackendCategory[]>("/admin/services/categories", { token });
  return rows.map(mapCategory);
}

export type ServiceCategoryInput = {
  slug: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  icon?: string | null;
  parentId?: string | null;
  sortOrder?: number;
  isActive?: boolean;
};

const categoryBody = (input: ServiceCategoryInput) =>
  JSON.stringify({
    slug: input.slug,
    title: input.title,
    subtitle: input.subtitle ?? null,
    description: input.description ?? null,
    icon: input.icon ?? null,
    parent_id: input.parentId ?? null,
    sort_order: input.sortOrder ?? 0,
    is_active: input.isActive ?? true,
  });

export async function createServiceCategory(token: string, input: ServiceCategoryInput) {
  return mapCategory(
    await requestJson<BackendCategory>("/admin/services/categories", {
      method: "POST",
      token,
      body: categoryBody(input),
    }),
  );
}

export async function updateServiceCategory(token: string, categoryId: string, input: ServiceCategoryInput) {
  return mapCategory(
    await requestJson<BackendCategory>(`/admin/services/categories/${categoryId}`, {
      method: "PATCH",
      token,
      body: categoryBody(input),
    }),
  );
}

/** Deactivates rather than deletes, so existing listings keep their home. */
export async function deactivateServiceCategory(token: string, categoryId: string) {
  return mapCategory(
    await requestJson<BackendCategory>(`/admin/services/categories/${categoryId}`, {
      method: "DELETE",
      token,
    }),
  );
}

/**
 * Moderates one listing. `status` and `reason` are query parameters, not a body — and the API
 * refuses a `rejected` without a reason, so the caller must collect one.
 */
export async function setServiceListingStatus(
  token: string,
  serviceId: string,
  status: ServiceListingStatus,
  reason?: string | null,
) {
  const query = new URLSearchParams({ status });
  if (reason?.trim()) query.set("reason", reason.trim());
  return mapListing(
    await requestJson<BackendListing>(`/admin/services/listings/${serviceId}/status?${query}`, {
      method: "POST",
      token,
    }),
  );
}

/** One provider application, as an administrator reviews it. */
export type ProviderApplication = {
  storeId: string;
  storeName: string;
  slug: string;
  verification: ProviderVerification;
  appliedAt: string | null;
  headline: string | null;
  bio: string | null;
  yearsExperience: number | null;
  categoryIds: string[];
  serviceAreas: string[];
  locationModes: string[];
  credentials: string[];
  portfolioUrls: string[];
  rejectionReason: string | null;
  /** What a reviewer asked for. Separate from a refusal, deliberately. */
  changesRequested: string | null;
  reviewedAt: string | null;
};

type BackendProviderApplication = {
  store_id: string;
  store_name: string;
  slug: string;
  verification: string;
  applied_at: string | null;
  headline: string | null;
  bio: string | null;
  years_experience: number | null;
  category_ids: string[];
  service_areas: string[];
  location_modes: string[];
  credentials: string[];
  portfolio_urls: string[];
  rejection_reason: string | null;
  changes_requested?: string | null;
  reviewed_at?: string | null;
};

function mapApplication(row: BackendProviderApplication): ProviderApplication {
  return {
    storeId: row.store_id,
    storeName: row.store_name,
    slug: row.slug,
    verification: row.verification as ProviderVerification,
    appliedAt: row.applied_at,
    headline: row.headline,
    bio: row.bio,
    yearsExperience: row.years_experience,
    categoryIds: row.category_ids ?? [],
    serviceAreas: row.service_areas ?? [],
    locationModes: row.location_modes ?? [],
    credentials: row.credentials ?? [],
    portfolioUrls: row.portfolio_urls ?? [],
    rejectionReason: row.rejection_reason,
    changesRequested: row.changes_requested ?? null,
    reviewedAt: row.reviewed_at ?? null,
  };
}

/**
 * The provider review queue, oldest ask first.
 *
 * Stores switched on before applications existed have no `appliedAt` and sort
 * last: there is nothing on them to read, so they are not the work.
 */
export async function getProviderApplications(
  token: string,
  verification: ProviderVerification = "pending",
): Promise<ProviderApplication[]> {
  const rows = await requestJson<BackendProviderApplication[]>(
    `/admin/services/providers/applications?verification=${verification}`,
    { token },
  );
  return rows.map(mapApplication);
}

/** What a reviewer can do with an application. */
export const APPLICATION_DECISIONS = ["approve", "reject", "request_changes"] as const;
export type ApplicationDecision = (typeof APPLICATION_DECISIONS)[number];

/**
 * Approve a provider, refuse them, or ask for one more thing.
 *
 * Three outcomes, because two forced every incomplete application into a
 * refusal — and most are not bad applications. An unreadable certificate or a
 * three-image portfolio is a question, and refusing it costs the vendor their
 * standing while they retake one photograph.
 *
 * `reason` is required for anything but an approval: a refusal or a request a
 * vendor cannot act on just produces an identical re-application.
 *
 * Distinct from `setProviderVerification`, which sets the flag directly and
 * carries no explanation. That one stays for corrections; this is the queue's.
 */
export async function decideProviderApplication(
  token: string,
  storeId: string,
  decision: ApplicationDecision,
  reason?: string | null,
): Promise<ProviderApplication> {
  return mapApplication(
    await requestJson<BackendProviderApplication>(
      `/admin/services/providers/${storeId}/decision`,
      {
        method: "POST",
        token,
        body: JSON.stringify({ decision, reason: reason?.trim() || null }),
      },
    ),
  );
}

export async function setProviderVerification(
  token: string,
  storeId: string,
  verification: ProviderVerification,
) {
  return requestJson<unknown>(
    `/admin/services/providers/${storeId}/verification?verification=${verification}`,
    { method: "POST", token },
  );
}

/** Switch products and/or services on for a store. At least one is required. */
export async function setStoreOfferings(token: string, storeId: string, offerings: ("products" | "services")[]) {
  return requestJson<unknown>(`/admin/services/providers/${storeId}/offerings`, {
    method: "POST",
    token,
    body: JSON.stringify({ offerings }),
  });
}

/** What settling a dispute does to the held money. */
export const DISPUTE_OUTCOMES = ["completed", "cancelled"] as const;
export type DisputeOutcome = (typeof DISPUTE_OUTCOMES)[number];

/**
 * Settle a disputed booking. Requires finance admin.
 *
 * `outcome` and `note` are **query parameters**, not a body, and the note is mandatory: it is
 * the audit trail for a decision that moves money. `completed` releases the hold to the provider
 * through the ordinary escrow path; `cancelled` leaves the funds in treasury for the existing
 * refund process rather than releasing them anywhere.
 */
export async function resolveBookingDispute(
  token: string,
  bookingId: string,
  payload: { outcome: DisputeOutcome; note: string },
) {
  const query = new URLSearchParams({ outcome: payload.outcome, note: payload.note });
  return mapBooking(
    await requestJson<BackendBooking>(
      `/admin/services/bookings/${bookingId}/resolve-dispute?${query}`,
      { method: "POST", token },
    ),
  );
}

/* ---------- The dispute desk ---------- */

export const DISPUTE_STATUSES = ["open", "resolved", "withdrawn"] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

/** Readable labels for the API's reason codes. */
export const DISPUTE_REASON_LABELS: Record<string, string> = {
  work_not_done: "Work never done",
  work_incomplete: "Started, not finished",
  work_unsatisfactory: "Done badly",
  not_as_described: "Not as described",
  provider_no_show: "Provider no-show",
  scope_disagreement: "Scope disagreement",
  overcharged: "Overcharged",
  other: "Other",
};

export const DISPUTE_OUTCOME_SOUGHT_LABELS: Record<string, string> = {
  full_refund: "Full refund",
  partial_refund: "Partial refund",
  work_completed: "Job finished",
  redo: "Work redone",
  other: "Other",
};

export type DisputeEvidence = {
  id: string;
  actorRole: "customer" | "provider" | "admin";
  fileUrl: string;
  fileKind: "image" | "file";
  fileName: string | null;
  caption: string | null;
  createdAt: string;
};

/**
 * One dispute, with the booking it concerns.
 *
 * Flattened by the API on purpose: an administrator settling this is deciding
 * where real money goes, and opening four screens to find out how much is held
 * and who the provider is is how the wrong amount gets refunded.
 */
export type ServiceDispute = {
  id: string;
  reference: string;
  bookingId: string;
  raisedByRole: "customer" | "provider";
  reasonCode: string;
  description: string;
  desiredOutcome: string | null;
  respondentStatement: string | null;
  respondentRespondedAt: string | null;
  status: DisputeStatus;
  resolution: DisputeOutcome | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  evidence: DisputeEvidence[];
  bookingNumber: string | null;
  bookingStatus: string | null;
  serviceTitle: string | null;
  storeId: string | null;
  storeName: string | null;
  customerName: string | null;
  providerName: string | null;
  currency: string;
  totalAmount: number;
  amountPaid: number;
  /** What the resolution actually moves. Derived server-side from the escrow. */
  amountHeld: number;
  scheduledStartAt: string | null;
  workCompletedAt: string | null;
  earningsReleasedAt: string | null;
};

type BackendDisputeEvidence = {
  id: string;
  actor_role: string;
  file_url: string;
  file_kind: string;
  file_name?: string | null;
  caption?: string | null;
  created_at: string;
};

type BackendDispute = {
  id: string;
  reference: string;
  booking_id: string;
  raised_by_role: string;
  reason_code: string;
  description: string;
  desired_outcome?: string | null;
  respondent_statement?: string | null;
  respondent_responded_at?: string | null;
  status: string;
  resolution?: string | null;
  resolution_note?: string | null;
  resolved_at?: string | null;
  created_at: string;
  evidence?: BackendDisputeEvidence[];
  booking_number?: string | null;
  booking_status?: string | null;
  service_title?: string | null;
  store_id?: string | null;
  store_name?: string | null;
  customer_name?: string | null;
  provider_name?: string | null;
  currency?: string;
  total_amount?: number;
  amount_paid?: number;
  amount_held?: number;
  scheduled_start_at?: string | null;
  work_completed_at?: string | null;
  earnings_released_at?: string | null;
};

function mapDispute(row: BackendDispute): ServiceDispute {
  return {
    id: row.id,
    reference: row.reference,
    bookingId: row.booking_id,
    raisedByRole: row.raised_by_role as ServiceDispute["raisedByRole"],
    reasonCode: row.reason_code,
    description: row.description,
    desiredOutcome: row.desired_outcome ?? null,
    respondentStatement: row.respondent_statement ?? null,
    respondentRespondedAt: row.respondent_responded_at ?? null,
    status: row.status as DisputeStatus,
    resolution: (row.resolution ?? null) as DisputeOutcome | null,
    resolutionNote: row.resolution_note ?? null,
    resolvedAt: row.resolved_at ?? null,
    createdAt: row.created_at,
    evidence: (row.evidence ?? []).map((e) => ({
      id: e.id,
      actorRole: e.actor_role as DisputeEvidence["actorRole"],
      fileUrl: e.file_url,
      // Anything not called an image is offered as a download rather than
      // rendered into a broken <img>.
      fileKind: e.file_kind === "image" ? "image" : "file",
      fileName: e.file_name ?? null,
      caption: e.caption ?? null,
      createdAt: e.created_at,
    })),
    bookingNumber: row.booking_number ?? null,
    bookingStatus: row.booking_status ?? null,
    serviceTitle: row.service_title ?? null,
    storeId: row.store_id ?? null,
    storeName: row.store_name ?? null,
    customerName: row.customer_name ?? null,
    providerName: row.provider_name ?? null,
    currency: row.currency ?? "GHS",
    totalAmount: row.total_amount ?? 0,
    amountPaid: row.amount_paid ?? 0,
    amountHeld: row.amount_held ?? 0,
    scheduledStartAt: row.scheduled_start_at ?? null,
    workCompletedAt: row.work_completed_at ?? null,
    earningsReleasedAt: row.earnings_released_at ?? null,
  };
}

/**
 * The dispute queue, oldest first. Requires finance admin.
 *
 * Open cases by default, because that is the work: every day one sits is a day
 * a provider's money is held and a customer has no answer.
 */
export async function getServiceDisputes(
  token: string,
  status: DisputeStatus | "" = "open",
  limit = 50,
  offset = 0,
): Promise<ServiceDispute[]> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) query.set("status", status);
  const rows = await requestJson<BackendDispute[]>(
    `/admin/services/disputes?${query}`,
    { token },
  );
  return rows.map(mapDispute);
}

/** One case: both accounts, all evidence, and the booking it concerns. */
export async function getServiceDispute(token: string, disputeId: string): Promise<ServiceDispute> {
  return mapDispute(
    await requestJson<BackendDispute>(`/admin/services/disputes/${disputeId}`, { token }),
  );
}

/** Record something learned off-platform — a phone call, an email. */
export async function addDisputeNote(
  token: string,
  disputeId: string,
  note: string,
): Promise<ServiceDispute> {
  return mapDispute(
    await requestJson<BackendDispute>(`/admin/services/disputes/${disputeId}/notes`, {
      method: "POST",
      token,
      body: JSON.stringify({ note }),
    }),
  );
}

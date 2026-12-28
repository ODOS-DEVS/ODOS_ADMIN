import { ApiError, requestJson } from "@/api/client";
import type { AdminPage } from "@/types/pagination";
import type {
  AdminResource,
  CtaRequirement,
  ResourceAnalytics,
  ResourceAudience,
  ResourceCategory,
  ResourceCategoryRef,
  ResourceCta,
  ResourceDetail,
  ResourceKind,
  ResourceSection,
  ResourceSectionConfig,
  ResourceSectionKind,
  ResourceStatus,
  ResourceSuggestion,
  ResourceSummary,
  ResourceVideo,
  SuggestionStatus,
} from "@/types/resources";
import { blocksFromApi } from "@/utils/resources/blocks";

/**
 * Admin client for the Resources hub — `/api/admin/resources/*`.
 *
 * Reads need `resources.view`, writes `resources.manage`. Written strictly to
 * the shared contract; everything is mapped to camelCase here so pages never
 * see the wire format.
 */

const BASE = "/admin/resources";

// ---------------------------------------------------------------------------
// Wire types

type Json = Record<string, unknown>;

const str = (value: unknown): string => (typeof value === "string" ? value : "");
const strOrNull = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const numOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const strArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
const obj = (value: unknown): Json | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Json) : null);
const arr = (value: unknown): Json[] => (Array.isArray(value) ? (value.filter((entry) => obj(entry)) as Json[]) : []);

function mapCategoryRef(raw: unknown): ResourceCategoryRef | null {
  const value = obj(raw);
  if (!value || !value.id) return null;
  return { id: str(value.id), slug: str(value.slug), title: str(value.title) };
}

function mapVideo(raw: unknown): ResourceVideo | null {
  const value = obj(raw);
  if (!value) return null;
  return {
    provider: str(value.provider) || "file",
    embedUrl: strOrNull(value.embed_url),
    videoUrl: strOrNull(value.video_url),
    thumbnailUrl: strOrNull(value.thumbnail_url),
    width: numOrNull(value.width),
    height: numOrNull(value.height),
    durationSeconds: numOrNull(value.duration_seconds),
  };
}

function mapCta(raw: unknown): ResourceCta | null {
  const value = obj(raw);
  if (!value || !str(value.label) || !str(value.href)) return null;
  return {
    label: str(value.label),
    href: str(value.href),
    requires: (str(value.requires) || "none") as CtaRequirement,
  };
}

function mapSummary(raw: Json): ResourceSummary {
  const stats = obj(raw.stats);
  return {
    id: str(raw.id),
    slug: str(raw.slug),
    kind: (str(raw.kind) || "guide") as ResourceKind,
    title: str(raw.title),
    summary: str(raw.summary),
    coverImageUrl: strOrNull(raw.cover_image_url),
    category: mapCategoryRef(raw.category),
    tags: strArray(raw.tags),
    audiences: strArray(raw.audiences) as ResourceAudience[],
    isFeatured: Boolean(raw.is_featured),
    isMembersOnly: Boolean(raw.is_members_only),
    publishedAt: strOrNull(raw.published_at),
    updatedAt: strOrNull(raw.updated_at),
    readingMinutes: numOrNull(raw.reading_minutes),
    durationSeconds: numOrNull(raw.duration_seconds),
    video: mapVideo(raw.video),
    featureKey: strOrNull(raw.feature_key),
    cta: mapCta(raw.cta),
    stats: {
      views: num(stats?.views),
      helpful: num(stats?.helpful),
      notHelpful: num(stats?.not_helpful),
    },
  };
}

function mapDetail(raw: Json): ResourceDetail {
  return {
    ...mapSummary(raw),
    body: blocksFromApi(raw.body),
    related: arr(raw.related).map(mapSummary),
  };
}

function mapAdminResource(raw: Json): AdminResource {
  const createdBy = raw.created_by;
  return {
    ...mapSummary(raw),
    status: (str(raw.status) || "draft") as ResourceStatus,
    body: blocksFromApi(raw.body),
    relatedIds: strArray(raw.related_ids),
    guideVideoId: strOrNull(raw.guide_video_id),
    sortOrder: num(raw.sort_order),
    createdAt: strOrNull(raw.created_at),
    // The contract says "created_by name"; accept a plain string or {name}.
    createdBy:
      typeof createdBy === "string"
        ? createdBy
        : strOrNull(obj(createdBy)?.name) ?? strOrNull(raw.created_by_name),
  };
}

function mapCategory(raw: Json): ResourceCategory {
  return {
    id: str(raw.id),
    slug: str(raw.slug),
    title: str(raw.title),
    description: strOrNull(raw.description),
    icon: strOrNull(raw.icon),
    audience: (strOrNull(raw.audience) ?? strOrNull(raw.audience_hint)) as ResourceAudience | null,
    sortOrder: num(raw.sort_order),
    isActive: raw.is_active === undefined ? true : Boolean(raw.is_active),
    count: numOrNull(raw.count) ?? numOrNull(raw.resource_count),
  };
}

function mapSectionConfig(raw: unknown): ResourceSectionConfig {
  const value = obj(raw) ?? {};
  return {
    resourceIds: strArray(value.resource_ids),
    categoryId: strOrNull(value.category_id),
    kind: strOrNull(value.kind) as ResourceKind | null,
    audience: strOrNull(value.audience) as ResourceAudience | null,
    limit: numOrNull(value.limit),
  };
}

function mapSection(raw: Json): ResourceSection {
  return {
    id: str(raw.id),
    title: str(raw.title),
    subtitle: strOrNull(raw.subtitle),
    kind: (str(raw.kind) || "collection") as ResourceSectionKind,
    config: mapSectionConfig(raw.config),
    sortOrder: num(raw.sort_order),
    isEnabled: raw.is_enabled === undefined ? true : Boolean(raw.is_enabled),
  };
}

function mapSuggestion(raw: Json): ResourceSuggestion {
  return {
    id: str(raw.id),
    topic: str(raw.topic),
    details: strOrNull(raw.details),
    audience: strOrNull(raw.audience),
    status: (str(raw.status) || "new") as SuggestionStatus,
    createdAt: strOrNull(raw.created_at),
    count: numOrNull(raw.count),
  };
}

/** Rates may arrive as 0–1 or 0–100; always hand back 0–1. */
function rate(value: unknown): number | null {
  const n = numOrNull(value);
  if (n === null) return null;
  return n > 1 ? n / 100 : n;
}

function mapAnalytics(raw: Json): ResourceAnalytics {
  const totals = obj(raw.totals) ?? {};
  return {
    totals: {
      views: num(totals.views),
      uniqueViewers: num(totals.unique_viewers),
      plays: num(totals.plays),
      completions: num(totals.completions),
      bookmarks: num(totals.bookmarks),
      helpful: num(totals.helpful),
      notHelpful: num(totals.not_helpful),
    },
    topResources: arr(raw.top_resources).map((row) => ({
      id: str(row.id),
      title: str(row.title),
      kind: str(row.kind),
      views: num(row.views),
      plays: num(row.plays),
      completionRate: rate(row.completion_rate),
      helpfulRate: rate(row.helpful_rate),
    })),
    byCategory: arr(raw.by_category).map((row) => ({ title: str(row.title) || "Uncategorised", views: num(row.views) })),
    byKind: arr(raw.by_kind).map((row) => ({ kind: str(row.kind), views: num(row.views) })),
    byAudience: arr(raw.by_audience).map((row) => ({ audience: str(row.audience), views: num(row.views) })),
    zeroResultSearches: arr(raw.zero_result_searches).map((row) => ({ term: str(row.term), count: num(row.count) })),
    lowHelpful: arr(raw.low_helpful).map((row) => ({
      id: str(row.id),
      title: str(row.title),
      helpful: num(row.helpful),
      notHelpful: num(row.not_helpful),
    })),
    daily: arr(raw.daily).map((row) => ({ date: str(row.date), views: num(row.views), plays: num(row.plays) })),
  };
}

/** Lists come as `{items, total}`; tolerate a bare array from an older build. */
function listItems(payload: unknown): Json[] {
  if (Array.isArray(payload)) return arr(payload);
  return arr(obj(payload)?.items);
}

// ---------------------------------------------------------------------------
// Errors

/** True when the endpoint is not there yet (backend not deployed) rather than a real failure. */
export function isNotDeployed(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 405);
}

/**
 * Plain words for what went wrong with a Resources request. `subject` is the
 * thing being acted on, e.g. "this resource".
 */
export function describeResourceError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) {
    return error instanceof Error && error.message ? error.message : fallback;
  }
  switch (error.status) {
    case 403:
      return "Your role can't do this. Managing Resources needs the Manage resources permission — ask a super admin.";
    case 404:
      return error.message && !/status 404/.test(error.message)
        ? error.message
        : "It isn't there any more — it may have been deleted, or Resources isn't switched on for this server yet.";
    case 409:
      return error.message && !/status 409/.test(error.message)
        ? error.message
        : "That clashes with something that already exists (often the slug). Change it and try again.";
    case 422:
      return error.message && !/status 422/.test(error.message)
        ? `Some details need fixing: ${error.message}`
        : "Some details need fixing before this can be saved.";
    default:
      return error.message || fallback;
  }
}

// ---------------------------------------------------------------------------
// Resources

export type ResourceListParams = {
  status?: ResourceStatus | "";
  kind?: ResourceKind | "";
  category?: string;
  q?: string;
  limit?: number;
  offset?: number;
};

export type ResourceListResult = AdminPage<AdminResource> & { total: number | null };

function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export async function listResources(token: string, params: ResourceListParams = {}): Promise<ResourceListResult> {
  const limit = params.limit ?? 25;
  const offset = params.offset ?? 0;
  const payload = await requestJson<unknown>(
    `${BASE}${query({ status: params.status, kind: params.kind, category: params.category, q: params.q?.trim(), limit, offset })}`,
    { token },
  );
  const items = listItems(payload).map(mapAdminResource);
  const total = numOrNull(obj(payload)?.total);
  const hasMore =
    total !== null ? offset + items.length < total : Boolean(obj(payload)?.has_more) || items.length >= limit;
  return { items, has_more: hasMore && items.length > 0, total };
}

/** Every resource matching `params`, walking pages. For pickers and reordering. */
export async function listAllResources(token: string, params: Omit<ResourceListParams, "limit" | "offset"> = {}) {
  const all: AdminResource[] = [];
  const limit = 100;
  for (let page = 0; page < 50; page += 1) {
    const result = await listResources(token, { ...params, limit, offset: page * limit });
    all.push(...result.items);
    if (!result.has_more) break;
  }
  return all;
}

export async function getResource(token: string, id: string) {
  const raw = await requestJson<Json>(`${BASE}/${encodeURIComponent(id)}`, { token });
  return mapAdminResource(raw);
}

/** Flat write payload — see `buildResourcePayload` in `utils/resources/resourceDraft.ts`. */
export type ResourceWritePayload = Record<string, unknown>;

export async function createResource(token: string, payload: ResourceWritePayload) {
  const raw = await requestJson<Json>(BASE, { method: "POST", token, body: JSON.stringify(payload) });
  return mapAdminResource(raw);
}

export async function updateResource(token: string, id: string, payload: ResourceWritePayload) {
  const raw = await requestJson<Json>(`${BASE}/${encodeURIComponent(id)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
  });
  return mapAdminResource(raw);
}

export async function deleteResource(token: string, id: string) {
  await requestJson<unknown>(`${BASE}/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

/** Some lifecycle endpoints may answer 204; then re-read the resource so the caller always gets one back. */
async function lifecycle(token: string, id: string, action: string, body?: Json): Promise<AdminResource> {
  const raw = await requestJson<Json | undefined>(`${BASE}/${encodeURIComponent(id)}/${action}`, {
    method: "POST",
    token,
    body: body ? JSON.stringify(body) : undefined,
  });
  return raw && obj(raw)?.id ? mapAdminResource(raw) : getResource(token, id);
}

/** Publish now, or schedule by passing a future ISO date-time. */
export function publishResource(token: string, id: string, publishedAt?: string | null) {
  return lifecycle(token, id, "publish", publishedAt ? { published_at: publishedAt } : {});
}

export function unpublishResource(token: string, id: string) {
  return lifecycle(token, id, "unpublish");
}

export function archiveResource(token: string, id: string) {
  return lifecycle(token, id, "archive");
}

export function restoreResource(token: string, id: string) {
  return lifecycle(token, id, "restore");
}

export async function getResourcePreview(token: string, id: string) {
  const raw = await requestJson<Json>(`${BASE}/${encodeURIComponent(id)}/preview`, { token });
  return mapDetail(raw);
}

export async function reorderResources(token: string, ids: string[]) {
  await requestJson<unknown>(`${BASE}/reorder`, { method: "POST", token, body: JSON.stringify({ ids }) });
}

/** Creates a draft video resource that reuses a guided video's asset. */
export async function createResourceFromGuideVideo(token: string, guideVideoId: string) {
  const raw = await requestJson<Json>(`${BASE}/from-guide-video/${encodeURIComponent(guideVideoId)}`, {
    method: "POST",
    token,
  });
  return mapAdminResource(raw);
}

// ---------------------------------------------------------------------------
// Categories

export type CategoryDraft = {
  title: string;
  slug: string;
  description: string;
  icon: string;
  audience: ResourceAudience | "";
  isActive: boolean;
};

function categoryPayload(draft: Partial<CategoryDraft>) {
  const payload: Json = {};
  if (draft.title !== undefined) payload.title = draft.title.trim();
  if (draft.slug !== undefined) payload.slug = draft.slug.trim();
  if (draft.description !== undefined) payload.description = draft.description.trim() || null;
  if (draft.icon !== undefined) payload.icon = draft.icon.trim() || null;
  if (draft.audience !== undefined) payload.audience = draft.audience || null;
  if (draft.isActive !== undefined) payload.is_active = draft.isActive;
  return payload;
}

export async function listResourceCategories(token: string) {
  const payload = await requestJson<unknown>(`${BASE}/categories`, { token });
  return listItems(payload)
    .map(mapCategory)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createResourceCategory(token: string, draft: CategoryDraft) {
  const raw = await requestJson<Json>(`${BASE}/categories`, {
    method: "POST",
    token,
    body: JSON.stringify(categoryPayload(draft)),
  });
  return mapCategory(raw);
}

export async function updateResourceCategory(token: string, id: string, draft: Partial<CategoryDraft>) {
  const raw = await requestJson<Json>(`${BASE}/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(categoryPayload(draft)),
  });
  return mapCategory(raw);
}

export async function deleteResourceCategory(token: string, id: string) {
  await requestJson<unknown>(`${BASE}/categories/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

export async function reorderResourceCategories(token: string, ids: string[]) {
  await requestJson<unknown>(`${BASE}/categories/reorder`, { method: "POST", token, body: JSON.stringify({ ids }) });
}

// ---------------------------------------------------------------------------
// Homepage sections

export type SectionDraft = {
  title: string;
  subtitle: string;
  kind: ResourceSectionKind;
  config: ResourceSectionConfig;
  isEnabled: boolean;
};

function sectionConfigPayload(config: ResourceSectionConfig, kind: ResourceSectionKind): Json {
  // Only the keys this kind of section reads, so stale picks never linger.
  const payload: Json = {};
  if (kind === "featured" || kind === "collection") payload.resource_ids = config.resourceIds ?? [];
  if (kind === "category") payload.category_id = config.categoryId ?? null;
  if (kind === "kind") payload.kind = config.kind ?? null;
  if (config.audience) payload.audience = config.audience;
  if (config.limit) payload.limit = config.limit;
  return payload;
}

function sectionPayload(draft: Partial<SectionDraft>, kindForConfig?: ResourceSectionKind) {
  const payload: Json = {};
  if (draft.title !== undefined) payload.title = draft.title.trim();
  if (draft.subtitle !== undefined) payload.subtitle = draft.subtitle.trim() || null;
  if (draft.kind !== undefined) payload.kind = draft.kind;
  if (draft.config !== undefined) payload.config = sectionConfigPayload(draft.config, draft.kind ?? kindForConfig ?? "collection");
  if (draft.isEnabled !== undefined) payload.is_enabled = draft.isEnabled;
  return payload;
}

export async function listResourceSections(token: string) {
  const payload = await requestJson<unknown>(`${BASE}/sections`, { token });
  return listItems(payload)
    .map(mapSection)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function createResourceSection(token: string, draft: SectionDraft) {
  const raw = await requestJson<Json>(`${BASE}/sections`, {
    method: "POST",
    token,
    body: JSON.stringify(sectionPayload(draft)),
  });
  return mapSection(raw);
}

export async function updateResourceSection(
  token: string,
  id: string,
  draft: Partial<SectionDraft>,
  currentKind?: ResourceSectionKind,
) {
  const raw = await requestJson<Json>(`${BASE}/sections/${encodeURIComponent(id)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify(sectionPayload(draft, currentKind)),
  });
  return mapSection(raw);
}

export async function deleteResourceSection(token: string, id: string) {
  await requestJson<unknown>(`${BASE}/sections/${encodeURIComponent(id)}`, { method: "DELETE", token });
}

export async function reorderResourceSections(token: string, ids: string[]) {
  await requestJson<unknown>(`${BASE}/sections/reorder`, { method: "POST", token, body: JSON.stringify({ ids }) });
}

// ---------------------------------------------------------------------------
// Suggestions

export async function listResourceSuggestions(token: string, status?: SuggestionStatus | "") {
  const payload = await requestJson<unknown>(`${BASE}/suggestions${query({ status })}`, { token });
  return listItems(payload).map(mapSuggestion);
}

export async function updateResourceSuggestion(token: string, id: string, status: SuggestionStatus) {
  const raw = await requestJson<Json | undefined>(`${BASE}/suggestions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    token,
    body: JSON.stringify({ status }),
  });
  return raw && obj(raw)?.id ? mapSuggestion(raw) : null;
}

// ---------------------------------------------------------------------------
// Analytics

export type AnalyticsDays = 7 | 30 | 90;

export async function getResourceAnalytics(token: string, days: AnalyticsDays) {
  const raw = await requestJson<Json>(`${BASE}/analytics${query({ days })}`, { token });
  return mapAnalytics(raw);
}

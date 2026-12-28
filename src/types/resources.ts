/**
 * Resources hub — the shapes the admin works with, in camelCase.
 *
 * The API speaks snake_case (see `src/api/resourcesApi.ts` for the mapping);
 * everything past the API layer uses these.
 */

export type ResourceKind = "video" | "guide" | "spotlight" | "tip" | "update" | "story" | "faq";

export type ResourceAudience =
  | "everyone"
  | "shoppers"
  | "product_vendors"
  | "service_providers"
  | "hybrid_vendors";

/** What the API stores. "Scheduled" is derived: published with a future `publishedAt`. */
export type ResourceStatus = "draft" | "published" | "archived";

/** What the library shows: the stored status, with scheduled split out. */
export type ResourceDisplayStatus = ResourceStatus | "scheduled";

export type CtaRequirement = "none" | "signed_in" | "vendor" | "product_vendor" | "service_provider";

export type VideoProvider = "cloudinary" | "youtube" | "vimeo" | "file";

// ---------------------------------------------------------------------------
// Body blocks — a constrained list, never HTML.

export type ParagraphBlock = { type: "paragraph"; text: string };
export type HeadingBlock = { type: "heading"; text: string };
export type StepItem = { title: string; text: string; imageUrl?: string };
export type StepsBlock = { type: "steps"; items: StepItem[] };
export type TipBlock = { type: "tip"; text: string };
export type ImageBlock = { type: "image"; url: string; caption?: string };
export type ListBlock = { type: "list"; items: string[] };
export type QaItem = { q: string; a: string };
export type QaBlock = { type: "qa"; items: QaItem[] };

export type ResourceBlock =
  | ParagraphBlock
  | HeadingBlock
  | StepsBlock
  | TipBlock
  | ImageBlock
  | ListBlock
  | QaBlock;

export type ResourceBlockType = ResourceBlock["type"];

// ---------------------------------------------------------------------------

export type ResourceCategoryRef = { id: string; slug: string; title: string };

export type ResourceVideo = {
  provider: VideoProvider | string;
  embedUrl: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
};

export type ResourceCta = { label: string; href: string; requires: CtaRequirement };

export type ResourceStats = { views: number; helpful: number; notHelpful: number };

/** A resource as the public site sees it (list shape). */
export type ResourceSummary = {
  id: string;
  slug: string;
  kind: ResourceKind;
  title: string;
  summary: string;
  coverImageUrl: string | null;
  category: ResourceCategoryRef | null;
  tags: string[];
  audiences: ResourceAudience[];
  isFeatured: boolean;
  isMembersOnly: boolean;
  publishedAt: string | null;
  updatedAt: string | null;
  readingMinutes: number | null;
  durationSeconds: number | null;
  video: ResourceVideo | null;
  featureKey: string | null;
  cta: ResourceCta | null;
  stats: ResourceStats;
};

/** Public detail shape, also what the admin preview endpoint returns. */
export type ResourceDetail = ResourceSummary & {
  body: ResourceBlock[];
  related: ResourceSummary[];
};

export type AdminResource = ResourceSummary & {
  status: ResourceStatus;
  body: ResourceBlock[];
  relatedIds: string[];
  guideVideoId: string | null;
  sortOrder: number;
  createdAt: string | null;
  createdBy: string | null;
};

export type ResourceCategory = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  icon: string | null;
  audience: ResourceAudience | null;
  sortOrder: number;
  isActive: boolean;
  /** Resources filed under it, when the API reports it. */
  count: number | null;
};

export type ResourceSectionKind =
  | "featured"
  | "collection"
  | "latest"
  | "popular"
  | "for_you"
  | "category"
  | "kind";

export type ResourceSectionConfig = {
  resourceIds?: string[];
  categoryId?: string | null;
  kind?: ResourceKind | null;
  audience?: ResourceAudience | null;
  limit?: number | null;
};

export type ResourceSection = {
  id: string;
  title: string;
  subtitle: string | null;
  kind: ResourceSectionKind;
  config: ResourceSectionConfig;
  sortOrder: number;
  isEnabled: boolean;
};

export type SuggestionStatus = "new" | "planned" | "done" | "dismissed";

export type ResourceSuggestion = {
  id: string;
  topic: string;
  details: string | null;
  audience: string | null;
  status: SuggestionStatus;
  createdAt: string | null;
  /** How many people asked for much the same thing, when the API groups them. */
  count: number | null;
};

export type ResourceAnalytics = {
  totals: {
    views: number;
    uniqueViewers: number;
    plays: number;
    completions: number;
    bookmarks: number;
    helpful: number;
    notHelpful: number;
  };
  topResources: Array<{
    id: string;
    title: string;
    kind: ResourceKind | string;
    views: number;
    plays: number;
    completionRate: number | null;
    helpfulRate: number | null;
  }>;
  byCategory: Array<{ title: string; views: number }>;
  byKind: Array<{ kind: string; views: number }>;
  byAudience: Array<{ audience: string; views: number }>;
  zeroResultSearches: Array<{ term: string; count: number }>;
  lowHelpful: Array<{ id: string; title: string; helpful: number; notHelpful: number }>;
  daily: Array<{ date: string; views: number; plays: number }>;
};

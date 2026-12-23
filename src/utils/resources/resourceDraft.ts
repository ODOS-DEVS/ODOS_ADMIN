import type {
  AdminResource,
  CtaRequirement,
  ResourceAudience,
  ResourceBlock,
  ResourceKind,
} from "@/types/resources";
import { blocksToApi, createBlock, validateBlocks, type BlockIssue } from "@/utils/resources/blocks";
import { isAllowedHref } from "@/utils/resources/inlineText";
import { KIND_CONFIG } from "@/utils/resources/resourceMeta";
import { slugProblem, slugify } from "@/utils/resources/slug";
import { parseVideoUrl } from "@/utils/resources/videoSource";

/**
 * The editor's working copy of a resource, and the rules for turning it into
 * a save. Pure — the editor page owns state, this owns meaning.
 */

/** Where a video resource's player comes from. */
export type VideoSourceMode = "guide" | "upload" | "link";

export type ResourceDraft = {
  kind: ResourceKind;
  title: string;
  slug: string;
  /** False until someone edits the slug by hand; until then it follows the title. */
  slugEdited: boolean;
  summary: string;
  coverImageUrl: string;
  categoryId: string;
  tags: string[];
  audiences: ResourceAudience[];
  isMembersOnly: boolean;
  isFeatured: boolean;
  featureKey: string;
  ctaEnabled: boolean;
  ctaLabel: string;
  ctaHref: string;
  ctaRequires: CtaRequirement;
  relatedIds: string[];
  body: ResourceBlock[];
  videoSource: VideoSourceMode;
  guideVideoId: string;
  videoUrl: string;
  videoProvider: string;
  videoThumbnailUrl: string;
  videoPublicId: string;
  videoWidth: number | null;
  videoHeight: number | null;
  durationSeconds: number | null;
};

export const LIMITS = {
  title: 160,
  summary: 300,
  tags: 10,
  tag: 30,
  featureKey: 60,
  ctaLabel: 60,
} as const;

export function emptyDraft(kind: ResourceKind, title = ""): ResourceDraft {
  return {
    kind,
    title,
    slug: slugify(title),
    slugEdited: false,
    summary: "",
    coverImageUrl: "",
    categoryId: "",
    tags: [],
    audiences: ["everyone"],
    isMembersOnly: false,
    isFeatured: false,
    featureKey: "",
    ctaEnabled: false,
    ctaLabel: "",
    ctaHref: "",
    ctaRequires: "none",
    relatedIds: [],
    body: KIND_CONFIG[kind].starterBlocks.map(createBlock),
    videoSource: "guide",
    guideVideoId: "",
    videoUrl: "",
    videoProvider: "",
    videoThumbnailUrl: "",
    videoPublicId: "",
    videoWidth: null,
    videoHeight: null,
    durationSeconds: null,
  };
}

export function draftFromResource(resource: AdminResource): ResourceDraft {
  const video = resource.video;
  const videoSource: VideoSourceMode = resource.guideVideoId
    ? "guide"
    : video?.provider === "cloudinary"
      ? "upload"
      : video?.videoUrl
        ? "link"
        : "guide";
  return {
    kind: resource.kind,
    title: resource.title,
    slug: resource.slug,
    slugEdited: true,
    summary: resource.summary,
    coverImageUrl: resource.coverImageUrl ?? "",
    categoryId: resource.category?.id ?? "",
    tags: resource.tags,
    audiences: resource.audiences.length > 0 ? resource.audiences : ["everyone"],
    isMembersOnly: resource.isMembersOnly,
    isFeatured: resource.isFeatured,
    featureKey: resource.featureKey ?? "",
    ctaEnabled: Boolean(resource.cta),
    ctaLabel: resource.cta?.label ?? "",
    ctaHref: resource.cta?.href ?? "",
    ctaRequires: resource.cta?.requires ?? "none",
    relatedIds: resource.relatedIds,
    body: resource.body,
    videoSource,
    guideVideoId: resource.guideVideoId ?? "",
    videoUrl: resource.guideVideoId ? "" : (video?.videoUrl ?? ""),
    videoProvider: video?.provider ?? "",
    videoThumbnailUrl: video?.thumbnailUrl ?? "",
    videoPublicId: "",
    videoWidth: video?.width ?? null,
    videoHeight: video?.height ?? null,
    durationSeconds: video?.durationSeconds ?? resource.durationSeconds ?? null,
  };
}

/** Lowercase, trimmed, hyphen-joined tag; empty when nothing usable is left. */
export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, LIMITS.tag);
}

/** Add tags from typed text ("a, b c"), keeping order, dropping duplicates and anything past the limit. */
export function addTags(existing: string[], raw: string): string[] {
  const next = existing.slice();
  for (const piece of raw.split(/[,\n]/)) {
    const tag = normalizeTag(piece);
    if (tag && !next.includes(tag) && next.length < LIMITS.tags) next.push(tag);
  }
  return next;
}

/** A body block that has nothing typed in it yet. */
function isBlankBlock(block: ResourceBlock): boolean {
  switch (block.type) {
    case "paragraph":
    case "heading":
    case "tip":
      return !block.text.trim();
    case "image":
      return !block.url.trim() && !(block.caption ?? "").trim();
    case "steps":
      return block.items.every((step) => !step.title.trim() && !step.text.trim() && !(step.imageUrl ?? "").trim());
    case "list":
      return block.items.every((entry) => !entry.trim());
    case "qa":
      return block.items.every((entry) => !entry.q.trim() && !entry.a.trim());
  }
}

export type SaveMode = "draft" | "publish";

export type DraftErrors = Partial<
  Record<
    | "title"
    | "slug"
    | "summary"
    | "coverImageUrl"
    | "categoryId"
    | "tags"
    | "audiences"
    | "featureKey"
    | "cta"
    | "video"
    | "body",
    string
  >
>;

export type DraftValidation = {
  errors: DraftErrors;
  blockIssues: BlockIssue[];
  /** The body that will be saved (blank blocks dropped for drafts). */
  body: ResourceBlock[];
  ok: boolean;
};

/**
 * Check a draft. Saving a draft only needs what the server cannot do without
 * (a title, a slug, nothing malformed); publishing needs everything a visitor
 * will see.
 */
export function validateDraft(draft: ResourceDraft, mode: SaveMode): DraftValidation {
  const config = KIND_CONFIG[draft.kind];
  const errors: DraftErrors = {};
  const publishing = mode === "publish";

  if (!draft.title.trim()) errors.title = "Give it a title.";
  else if (draft.title.trim().length > LIMITS.title) errors.title = `Keep the title to ${LIMITS.title} characters.`;

  const slugIssue = slugProblem(draft.slug);
  if (slugIssue) errors.slug = slugIssue;

  if (draft.summary.length > LIMITS.summary) errors.summary = `Keep the summary to ${LIMITS.summary} characters.`;
  else if (publishing && !draft.summary.trim()) {
    errors.summary = "Add a one- or two-sentence summary — it is what people see on the card.";
  }

  if (draft.coverImageUrl.trim() && !/^https:\/\//i.test(draft.coverImageUrl.trim())) {
    errors.coverImageUrl = "The cover image link must start with https://";
  }

  if (publishing && !draft.categoryId) errors.categoryId = "Pick a category so people can browse to it.";

  if (draft.tags.length > LIMITS.tags) errors.tags = `Up to ${LIMITS.tags} tags.`;

  if (draft.audiences.length === 0) errors.audiences = "Pick at least one audience.";

  if (draft.featureKey.length > LIMITS.featureKey) errors.featureKey = "That feature key is too long.";
  else if (draft.featureKey && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.featureKey)) {
    errors.featureKey = "Use lowercase words joined by hyphens, e.g. saved-stores.";
  }

  if (draft.ctaEnabled) {
    if (!draft.ctaLabel.trim() || !draft.ctaHref.trim()) {
      errors.cta = "A button needs both a label and where it goes — or switch the button off.";
    } else if (draft.ctaLabel.trim().length > LIMITS.ctaLabel) {
      errors.cta = `Keep the button label to ${LIMITS.ctaLabel} characters.`;
    } else if (!isAllowedHref(draft.ctaHref)) {
      errors.cta = "The button must go to a page on Odos (like /seller/vouchers) or an https:// address.";
    }
  }

  if (config.video !== "none") {
    const hasGuide = draft.videoSource === "guide" && Boolean(draft.guideVideoId);
    const hasOwn = draft.videoSource !== "guide" && Boolean(draft.videoUrl.trim());
    if (draft.videoSource === "link" && draft.videoUrl.trim()) {
      const parsed = parseVideoUrl(draft.videoUrl);
      if (!parsed.ok) errors.video = parsed.reason;
    }
    if (!errors.video && publishing && config.video === "required" && !hasGuide && !hasOwn) {
      errors.video = "Add the video before publishing: pick a guided video, upload a file or paste a link.";
    }
    if (draft.videoThumbnailUrl.trim() && !/^https:\/\//i.test(draft.videoThumbnailUrl.trim())) {
      errors.video = errors.video ?? "The thumbnail link must start with https://";
    }
  }

  const body = publishing ? draft.body : draft.body.filter((block) => !isBlankBlock(block));
  if (publishing && config.body === "required" && body.filter((block) => !isBlankBlock(block)).length === 0) {
    errors.body = "Write the content before publishing.";
  }
  const blockIssues = validateBlocks(body);

  return { errors, blockIssues, body, ok: Object.keys(errors).length === 0 && blockIssues.length === 0 };
}

/**
 * The flat JSON the API takes on create/update.
 *
 * Contract assumptions (flat keys; the read shape nests `video` and `cta`):
 * `category_id`, `cta_label|cta_href|cta_requires` (all null when there is no
 * button), `guide_video_id` XOR `video_url` + `video_provider`, and
 * `video_thumbnail_url`, `video_public_id`, `video_width`, `video_height`,
 * `duration_seconds` for an own (uploaded/linked) video.
 */
export function buildResourcePayload(draft: ResourceDraft, body: ResourceBlock[]): Record<string, unknown> {
  const config = KIND_CONFIG[draft.kind];
  const trimmedOrNull = (value: string) => (value.trim() ? value.trim() : null);
  const usesVideo = config.video !== "none";
  const ownVideo = usesVideo && draft.videoSource !== "guide" && Boolean(draft.videoUrl.trim());
  const guideVideo = usesVideo && draft.videoSource === "guide" && Boolean(draft.guideVideoId);
  const parsed = ownVideo ? parseVideoUrl(draft.videoUrl) : null;

  return {
    kind: draft.kind,
    title: draft.title.trim(),
    slug: draft.slug.trim(),
    summary: draft.summary.trim(),
    cover_image_url: trimmedOrNull(draft.coverImageUrl),
    category_id: draft.categoryId || null,
    tags: draft.tags,
    audiences: draft.audiences,
    is_members_only: draft.isMembersOnly,
    is_featured: draft.isFeatured,
    feature_key: trimmedOrNull(draft.featureKey),
    cta_label: draft.ctaEnabled ? draft.ctaLabel.trim() : null,
    cta_href: draft.ctaEnabled ? draft.ctaHref.trim() : null,
    cta_requires: draft.ctaEnabled ? draft.ctaRequires : null,
    related_ids: draft.relatedIds,
    body: blocksToApi(body),
    guide_video_id: guideVideo ? draft.guideVideoId : null,
    video_url: ownVideo ? draft.videoUrl.trim() : null,
    video_provider: ownVideo
      ? draft.videoSource === "upload"
        ? "cloudinary"
        : parsed && parsed.ok
          ? parsed.provider
          : draft.videoProvider || "file"
      : null,
    video_thumbnail_url: ownVideo ? trimmedOrNull(draft.videoThumbnailUrl) : null,
    video_public_id: ownVideo ? trimmedOrNull(draft.videoPublicId) : null,
    video_width: ownVideo ? draft.videoWidth : null,
    video_height: ownVideo ? draft.videoHeight : null,
    duration_seconds: usesVideo && !guideVideo ? draft.durationSeconds : null,
  };
}

/** Map a 422's `loc` (e.g. ["body", "cta_href"]) to the editor field it belongs to. */
export function fieldForServerLoc(loc: Array<string | number>): keyof DraftErrors | null {
  const key = String(loc.find((part) => part !== "body" || loc.length === 1) ?? "");
  const map: Record<string, keyof DraftErrors> = {
    title: "title",
    slug: "slug",
    summary: "summary",
    cover_image_url: "coverImageUrl",
    category_id: "categoryId",
    tags: "tags",
    audiences: "audiences",
    feature_key: "featureKey",
    cta_label: "cta",
    cta_href: "cta",
    cta_requires: "cta",
    video_url: "video",
    video_provider: "video",
    guide_video_id: "video",
    video_thumbnail_url: "video",
    duration_seconds: "video",
  };
  if (loc[0] === "body" && loc[1] === "body") return "body";
  return map[key] ?? null;
}

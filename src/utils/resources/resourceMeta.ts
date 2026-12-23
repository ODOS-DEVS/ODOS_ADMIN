import type { StateTone } from "@/components/directory/StatePill";
import type {
  CtaRequirement,
  ResourceAudience,
  ResourceBlockType,
  ResourceDisplayStatus,
  ResourceKind,
  ResourceSectionKind,
  ResourceStatus,
  SuggestionStatus,
} from "@/types/resources";

/**
 * Words and rules for the Resources hub, in one place so the library, editor,
 * preview and analytics never disagree about what a "spotlight" is called or
 * which fields a tip has.
 */

export type KindConfig = {
  kind: ResourceKind;
  label: string;
  /** How the public site files it. */
  publicLabel: string;
  description: string;
  /** "required" | "optional" | "none" — whether the editor shows the video source. */
  video: "required" | "optional" | "none";
  /** Whether the body is required, optional (notes under a video), or absent. */
  body: "required" | "optional";
  /** Blocks offered in the editor, in the order of the "Add block" menu. */
  blocks: ResourceBlockType[];
  /** The block a new resource of this kind starts with. */
  starterBlocks: ResourceBlockType[];
  /** Whether the feature key field is emphasised (still optional). */
  featureKeyProminent: boolean;
};

export const KIND_CONFIG: Record<ResourceKind, KindConfig> = {
  video: {
    kind: "video",
    label: "Video",
    publicLabel: "Watch",
    description: "A guided video: reuse one from the app's guides, upload a file, or link YouTube or Vimeo.",
    video: "required",
    body: "optional",
    blocks: ["paragraph", "steps", "tip", "list"],
    starterBlocks: [],
    featureKeyProminent: false,
  },
  guide: {
    kind: "guide",
    label: "Quick guide",
    publicLabel: "Quick guides",
    description: "Step-by-step help for one task, with optional screenshots per step.",
    video: "none",
    body: "required",
    blocks: ["steps", "paragraph", "heading", "tip", "image", "list", "qa"],
    starterBlocks: ["paragraph", "steps"],
    featureKeyProminent: true,
  },
  spotlight: {
    kind: "spotlight",
    label: "Feature spotlight",
    publicLabel: "Feature spotlights",
    description: "What one Odos feature does, who it is for and how to start using it.",
    video: "optional",
    body: "required",
    blocks: ["paragraph", "heading", "list", "image", "steps", "tip", "qa"],
    starterBlocks: ["paragraph", "list"],
    featureKeyProminent: true,
  },
  tip: {
    kind: "tip",
    label: "Tip",
    publicLabel: "Tips & ideas",
    description: "A short, practical idea people can act on straight away.",
    video: "none",
    body: "required",
    blocks: ["paragraph", "tip", "list", "image"],
    starterBlocks: ["paragraph"],
    featureKeyProminent: false,
  },
  update: {
    kind: "update",
    label: "Odos update",
    publicLabel: "Odos updates",
    description: "Something new or changed on Odos, and what it means for people.",
    video: "optional",
    body: "required",
    blocks: ["paragraph", "heading", "list", "image", "tip"],
    starterBlocks: ["paragraph"],
    featureKeyProminent: true,
  },
  story: {
    kind: "story",
    label: "Story",
    publicLabel: "Stories",
    description: "A real account from the Odos community. Only publish genuine stories with permission.",
    video: "optional",
    body: "required",
    blocks: ["paragraph", "heading", "image", "qa", "list"],
    starterBlocks: ["paragraph"],
    featureKeyProminent: false,
  },
  faq: {
    kind: "faq",
    label: "Questions answered",
    publicLabel: "Questions answered",
    description: "Common questions on one topic, each with a clear answer.",
    video: "none",
    body: "required",
    blocks: ["qa", "paragraph", "tip"],
    starterBlocks: ["qa"],
    featureKeyProminent: false,
  },
};

export const KIND_ORDER: ResourceKind[] = ["video", "guide", "spotlight", "tip", "update", "faq", "story"];

export function kindLabel(kind: string): string {
  return KIND_CONFIG[kind as ResourceKind]?.label ?? kind.replace(/_/g, " ");
}

export const AUDIENCE_OPTIONS: Array<{ value: ResourceAudience; label: string; hint: string }> = [
  { value: "everyone", label: "Everyone", hint: "Recommended to all, signed in or not" },
  { value: "shoppers", label: "Shoppers", hint: "People buying on Odos" },
  { value: "product_vendors", label: "Product vendors", hint: "Stores that sell products" },
  { value: "service_providers", label: "Service providers", hint: "Stores that offer services" },
  { value: "hybrid_vendors", label: "Hybrid vendors", hint: "Stores doing both" },
];

export function audienceLabel(audience: string): string {
  return AUDIENCE_OPTIONS.find((option) => option.value === audience)?.label ?? audience.replace(/_/g, " ");
}

export const CTA_REQUIREMENT_OPTIONS: Array<{ value: CtaRequirement; label: string; hint: string }> = [
  { value: "none", label: "Anyone", hint: "The link works for every visitor." },
  { value: "signed_in", label: "Signed-in people", hint: "Signed-out visitors are asked to sign in first." },
  { value: "vendor", label: "Any vendor", hint: "Others are pointed to the vendor application." },
  { value: "product_vendor", label: "Product vendors", hint: "Only stores that sell products are sent there." },
  { value: "service_provider", label: "Service providers", hint: "Only stores that offer services are sent there." },
];

export const STATUS_LABELS: Record<ResourceDisplayStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  published: "Published",
  archived: "Archived",
};

export const STATUS_TONES: Record<ResourceDisplayStatus, StateTone> = {
  draft: "neutral",
  scheduled: "info",
  published: "success",
  archived: "warning",
};

/**
 * Published with a date still ahead counts as scheduled. A minute of grace:
 * "Publish now" stamps the server's clock, and a computer a few seconds behind
 * it would otherwise call a live resource scheduled.
 */
const CLOCK_GRACE_MS = 60_000;
export function displayStatus(
  status: ResourceStatus,
  publishedAt: string | null,
  now: number = Date.now(),
): ResourceDisplayStatus {
  if (status === "published" && publishedAt) {
    const at = Date.parse(publishedAt);
    if (Number.isFinite(at) && at > now + CLOCK_GRACE_MS) return "scheduled";
  }
  return status;
}

export const SECTION_KIND_OPTIONS: Array<{ value: ResourceSectionKind; label: string; hint: string }> = [
  { value: "featured", label: "Featured", hint: "Hand-picked highlights, in the order you set." },
  { value: "collection", label: "Collection", hint: "A hand-picked, ordered set on one theme." },
  { value: "latest", label: "Latest", hint: "Newest published resources, automatically." },
  { value: "popular", label: "Popular", hint: "Most viewed recently, automatically." },
  { value: "for_you", label: "For you", hint: "Matched to the visitor: shopper, vendor or provider." },
  { value: "category", label: "Category", hint: "Everything in one category." },
  { value: "kind", label: "Type", hint: "Everything of one type, e.g. all videos." },
];

export function sectionKindLabel(kind: string): string {
  return SECTION_KIND_OPTIONS.find((option) => option.value === kind)?.label ?? kind;
}

export const SUGGESTION_STATUS_LABELS: Record<SuggestionStatus, string> = {
  new: "New",
  planned: "Planned",
  done: "Done",
  dismissed: "Dismissed",
};

export const SUGGESTION_STATUS_TONES: Record<SuggestionStatus, StateTone> = {
  new: "warning",
  planned: "info",
  done: "success",
  dismissed: "neutral",
};

export const BLOCK_LABELS: Record<ResourceBlockType, { label: string; hint: string }> = {
  paragraph: { label: "Paragraph", hint: "A run of plain text." },
  heading: { label: "Heading", hint: "Splits a longer piece into sections." },
  steps: { label: "Steps", hint: "Numbered steps, each with an optional screenshot." },
  tip: { label: "Tip", hint: "A highlighted hint or shortcut." },
  image: { label: "Image", hint: "A picture with an optional caption." },
  list: { label: "List", hint: "Bulleted points." },
  qa: { label: "Questions & answers", hint: "Questions, each with its answer." },
};

/** Odos features a resource can be filed under. Free text is still accepted. */
export const FEATURE_KEY_SUGGESTIONS = [
  "orders",
  "checkout",
  "vouchers",
  "saved-stores",
  "wishlist",
  "reviews",
  "negotiations",
  "campaigns",
  "flash-sales",
  "product-sections",
  "services",
  "bookings",
  "payouts",
  "delivery",
  "store-setup",
  "messages",
];

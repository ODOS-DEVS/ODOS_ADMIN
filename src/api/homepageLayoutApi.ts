import { requestJson } from "@/api/client";

/**
 * Arranging the storefront home page.
 *
 * Everything *in* the home page already has its own screen — campaigns,
 * banners, flash events, categories, markets. This is the page itself: which
 * sections appear, in what order, under what heading, showing how many items.
 *
 * Editing writes to a draft. Shoppers see nothing until `publishLayout`.
 */

export type HomepageSection = {
  key: string;
  enabled: boolean;
  /** Null means the storefront uses the wording it ships with. */
  title: string | null;
  subtitle: string | null;
  limit: number | null;
  featured: string[];
};

export type HomepageLayout = {
  id: string;
  status: "draft" | "published" | "archived";
  sections: HomepageSection[];
  startsAt: string | null;
  endsAt: string | null;
  note: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
};

/** What a section is called, and which controls apply to it. */
export type SectionDefinition = {
  key: string;
  label: string;
  supportsLimit: boolean;
  /** `category_slug`, `store_id`, `product_id`, or null when it takes no list. */
  featuredKind: string | null;
};

export type HomepageWorkspace = {
  draft: HomepageLayout;
  live: HomepageLayout | null;
  scheduled: HomepageLayout[];
  history: HomepageLayout[];
  catalogue: SectionDefinition[];
  hasUnpublishedChanges: boolean;
};

type BackendSection = {
  key: string;
  enabled: boolean;
  title: string | null;
  subtitle: string | null;
  limit: number | null;
  featured: string[] | null;
};

type BackendLayout = {
  id: string;
  status: HomepageLayout["status"];
  sections: BackendSection[] | null;
  starts_at: string | null;
  ends_at: string | null;
  note: string | null;
  published_at: string | null;
  updated_at: string | null;
};

type BackendWorkspace = {
  draft: BackendLayout;
  live: BackendLayout | null;
  scheduled: BackendLayout[] | null;
  history: BackendLayout[] | null;
  catalogue: { key: string; label: string; supports_limit: boolean; featured_kind: string | null }[] | null;
  has_unpublished_changes: boolean;
};

const mapSection = (section: BackendSection): HomepageSection => ({
  key: section.key,
  enabled: section.enabled,
  title: section.title,
  subtitle: section.subtitle,
  limit: section.limit,
  featured: section.featured ?? [],
});

const mapLayout = (layout: BackendLayout): HomepageLayout => ({
  id: layout.id,
  status: layout.status,
  sections: (layout.sections ?? []).map(mapSection),
  startsAt: layout.starts_at,
  endsAt: layout.ends_at,
  note: layout.note,
  publishedAt: layout.published_at,
  updatedAt: layout.updated_at,
});

const mapWorkspace = (data: BackendWorkspace): HomepageWorkspace => ({
  draft: mapLayout(data.draft),
  live: data.live ? mapLayout(data.live) : null,
  scheduled: (data.scheduled ?? []).map(mapLayout),
  history: (data.history ?? []).map(mapLayout),
  catalogue: (data.catalogue ?? []).map((entry) => ({
    key: entry.key,
    label: entry.label,
    supportsLimit: entry.supports_limit,
    featuredKind: entry.featured_kind,
  })),
  hasUnpublishedChanges: data.has_unpublished_changes,
});

export async function getHomepageWorkspace(token: string) {
  return mapWorkspace(await requestJson<BackendWorkspace>("/admin/homepage/layout", { token }));
}

export async function saveHomepageDraft(
  token: string,
  payload: { sections: HomepageSection[]; startsAt: string | null; endsAt: string | null; note: string | null },
) {
  return mapWorkspace(
    await requestJson<BackendWorkspace>("/admin/homepage/layout/draft", {
      token,
      method: "PUT",
      body: JSON.stringify({
        sections: payload.sections.map((section) => ({
          key: section.key,
          enabled: section.enabled,
          title: section.title,
          subtitle: section.subtitle,
          // The backend rejects a limit on a section that shows no list, so
          // an untouched field is sent as null rather than as zero.
          limit: section.limit,
          featured: section.featured,
        })),
        starts_at: payload.startsAt,
        ends_at: payload.endsAt,
        note: payload.note,
      }),
    }),
  );
}

export async function publishHomepageLayout(token: string) {
  return mapWorkspace(
    await requestJson<BackendWorkspace>("/admin/homepage/layout/publish", { token, method: "POST" }),
  );
}

export async function restoreHomepageLayout(token: string, layoutId: string) {
  return mapWorkspace(
    await requestJson<BackendWorkspace>(`/admin/homepage/layout/${layoutId}/restore`, {
      token,
      method: "POST",
    }),
  );
}

import clsx from "clsx";
import { CalendarClock, ExternalLink, Eye, PencilLine, Rocket, Save } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getGuideVideos, type GuideVideo } from "@/api/guideVideosApi";
import {
  archiveResource,
  createResource,
  describeResourceError,
  getResource,
  listResourceCategories,
  publishResource,
  restoreResource,
  unpublishResource,
  updateResource,
} from "@/api/resourcesApi";
import { AdminDetailHeader, AdminPageSkeleton, HeaderActionButton } from "@/components/admin/AdminShell";
import { StatePill } from "@/components/directory/StatePill";
import { BlockEditor } from "@/components/resources/BlockEditor";
import { ImageField } from "@/components/resources/ImageField";
import { KindPicker } from "@/components/resources/KindPicker";
import { ResourcePicker } from "@/components/resources/ResourcePicker";
import { ResourcePreviewView, type PreviewModel } from "@/components/resources/ResourcePreviewView";
import { TagInput } from "@/components/resources/TagInput";
import { VideoSourceField } from "@/components/resources/VideoSourceField";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import { SectionCard } from "@/components/ui/SectionCard";
import { Toggle } from "@/components/ui/Toggle";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useResourceAccess } from "@/hooks/useResourceAccess";
import { useToast } from "@/hooks/useToast";
import type { AdminResource, ResourceAudience, ResourceCategory, ResourceKind } from "@/types/resources";
import { formatDateTime } from "@/utils/format";
import { estimateReadingMinutes, type BlockIssue } from "@/utils/resources/blocks";
import {
  LIMITS,
  buildResourcePayload,
  draftFromResource,
  emptyDraft,
  fieldForServerLoc,
  validateDraft,
  type DraftErrors,
  type ResourceDraft,
  type SaveMode,
} from "@/utils/resources/resourceDraft";
import {
  AUDIENCE_OPTIONS,
  CTA_REQUIREMENT_OPTIONS,
  FEATURE_KEY_SUGGESTIONS,
  KIND_CONFIG,
  KIND_ORDER,
  STATUS_LABELS,
  STATUS_TONES,
  displayStatus,
} from "@/utils/resources/resourceMeta";
import { slugify } from "@/utils/resources/slug";
import { publicResourceUrl } from "@/utils/resources/storefront";

function isKind(value: string | null): value is ResourceKind {
  return Boolean(value && (KIND_ORDER as string[]).includes(value));
}

/** "2027-01-12T09:30" (local) for a datetime-local input, one hour ahead by default. */
function defaultScheduleValue() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function CharCount({ value, max }: { value: string; max: number }) {
  const over = value.length > max;
  return (
    <span className={clsx("tabular-nums", over ? "text-danger-text" : "text-textSubtle")}>
      {value.length}/{max}
    </span>
  );
}

function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <SectionCard title={title} description={description} bodyClassName="space-y-4 p-4">
      {children}
    </SectionCard>
  );
}

export function ResourceEditorPage() {
  const { resourceId } = useParams<{ resourceId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const access = useResourceAccess();
  const readOnly = !access.canManage;
  const isNew = !resourceId;

  const [resource, setResource] = useState<AdminResource | null>(null);
  const [draft, setDraft] = useState<ResourceDraft | null>(() => {
    if (resourceId) return null;
    const kind = searchParams.get("kind");
    return isKind(kind) ? emptyDraft(kind, searchParams.get("title") ?? "") : null;
  });
  const [savedSnapshot, setSavedSnapshot] = useState<string>("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(!isNew);

  const [categories, setCategories] = useState<ResourceCategory[] | null>(null);
  const [guideVideos, setGuideVideos] = useState<GuideVideo[] | null>(null);
  const [guideVideosError, setGuideVideosError] = useState<string | null>(null);

  const [errors, setErrors] = useState<DraftErrors>({});
  const [blockIssues, setBlockIssues] = useState<BlockIssue[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "save" | "publish" | "schedule" | "status">(null);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState(defaultScheduleValue);
  const [kindPickerOpen, setKindPickerOpen] = useState(false);

  /** The resource already in hand, so moving from /new to /:id/edit after the first save doesn't reload it. */
  const loadedIdRef = useRef<string | null>(null);

  // Load the resource being edited.
  const load = useCallback(async () => {
    if (!token || !resourceId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const loaded = await getResource(token, resourceId);
      const loadedDraft = draftFromResource(loaded);
      loadedIdRef.current = loaded.id;
      setResource(loaded);
      setDraft(loadedDraft);
      setSavedSnapshot(JSON.stringify(loadedDraft));
    } catch (error) {
      setLoadError(describeResourceError(error, "Couldn't load this resource."));
    } finally {
      setIsLoading(false);
    }
  }, [token, resourceId]);

  useEffect(() => {
    if (resourceId && loadedIdRef.current === resourceId) return;
    void load();
  }, [load, resourceId]);

  // Categories and guided videos for the pickers. Either may fail on its own.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listResourceCategories(token)
      .then((items) => !cancelled && setCategories(items))
      .catch(() => !cancelled && setCategories([]));
    getGuideVideos(token)
      .then((items) => !cancelled && setGuideVideos(items))
      .catch((error) => {
        if (cancelled) return;
        setGuideVideos([]);
        setGuideVideosError(
          error instanceof ApiError && error.status === 403
            ? "Your role can't see guided videos (it needs the guides permission). Upload or link a video instead."
            : "Couldn't load guided videos. Upload or link a video instead.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const isDirty = draft !== null && JSON.stringify(draft) !== savedSnapshot;

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!isDirty || readOnly) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, readOnly]);

  const update = useCallback((patch: Partial<ResourceDraft>) => {
    setDraft((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      if (patch.title !== undefined && !current.slugEdited) next.slug = slugify(patch.title);
      return next;
    });
  }, []);

  const status = resource ? displayStatus(resource.status, resource.publishedAt) : "draft";
  const config = draft ? KIND_CONFIG[draft.kind] : null;

  const previewModel = useMemo<PreviewModel | null>(() => {
    if (!draft) return null;
    const guide = guideVideos?.find((video) => video.id === draft.guideVideoId);
    const hasVideo = config?.video !== "none";
    const video = !hasVideo
      ? null
      : draft.videoSource === "guide"
        ? guide
          ? {
              provider: guide.provider,
              embedUrl: null,
              videoUrl: guide.videoUrl,
              thumbnailUrl: guide.thumbnailUrl,
              width: guide.width,
              height: guide.height,
              durationSeconds: guide.durationSeconds,
            }
          : null
        : draft.videoUrl
          ? {
              provider: draft.videoProvider,
              embedUrl: null,
              videoUrl: draft.videoUrl,
              thumbnailUrl: draft.videoThumbnailUrl || null,
              width: draft.videoWidth,
              height: draft.videoHeight,
              durationSeconds: draft.durationSeconds,
            }
          : null;
    return {
      kind: draft.kind,
      title: draft.title,
      summary: draft.summary,
      coverImageUrl: draft.coverImageUrl || null,
      categoryTitle: categories?.find((entry) => entry.id === draft.categoryId)?.title ?? null,
      tags: draft.tags,
      audiences: draft.audiences,
      isMembersOnly: draft.isMembersOnly,
      publishedAt: resource?.publishedAt ?? null,
      readingMinutes: draft.body.length ? estimateReadingMinutes(draft.body) : null,
      video,
      cta: draft.ctaEnabled && draft.ctaLabel && draft.ctaHref
        ? { label: draft.ctaLabel, href: draft.ctaHref, requires: draft.ctaRequires }
        : null,
      body: draft.body,
      related: { count: draft.relatedIds.length },
    };
  }, [draft, guideVideos, categories, config, resource]);

  /** Show a failed save next to the fields it concerns. */
  const applyServerError = (error: unknown) => {
    const message = describeResourceError(error, "Couldn't save.");
    if (error instanceof ApiError) {
      if (error.status === 422 && error.fieldErrors?.length) {
        const next: DraftErrors = {};
        for (const entry of error.fieldErrors) {
          const field = fieldForServerLoc(entry.loc);
          if (field && !next[field]) next[field] = entry.msg;
        }
        setErrors(next);
      } else if (error.status === 409 && /slug/i.test(error.message)) {
        setErrors({ slug: error.message });
      }
    }
    setFormError(message);
    showToast({ title: "Not saved", description: message, tone: "error" });
  };

  /** Validate and persist. Resolves with the saved resource, or null when it did not save. */
  const persist = async (mode: SaveMode): Promise<AdminResource | null> => {
    if (!token || !draft) return null;
    const result = validateDraft(draft, mode);
    setErrors(result.errors);
    setBlockIssues(result.blockIssues);
    setFormError(null);
    if (!result.ok) {
      setView("edit");
      setFormError(
        mode === "publish"
          ? "A few things need finishing before this can go live — see the highlighted fields."
          : "Fix the highlighted fields to save.",
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return null;
    }
    const payload = buildResourcePayload(draft, result.body);
    try {
      const saved = resource ? await updateResource(token, resource.id, payload) : await createResource(token, payload);
      // Keep the editor's own working copy (e.g. blank blocks it dropped only on the wire).
      const kept = { ...draft, slugEdited: true, slug: saved.slug || draft.slug };
      setResource(saved);
      setDraft(kept);
      setSavedSnapshot(JSON.stringify(kept));
      setErrors({});
      loadedIdRef.current = saved.id;
      return saved;
    } catch (error) {
      applyServerError(error);
      return null;
    }
  };

  const handleSave = async () => {
    setBusy("save");
    const published = status === "published" || status === "scheduled";
    const saved = await persist(published ? "publish" : "draft");
    setBusy(null);
    if (saved && isNew) navigate(`/resources/${saved.id}/edit`, { replace: true });
    if (saved) {
      showToast({
        title: published ? "Changes are live" : "Draft saved",
        description: published ? undefined : "Only admins can see it until it's published.",
        tone: "success",
      });
    }
  };

  const handlePublish = async (at?: string) => {
    if (!token) return;
    setBusy(at ? "schedule" : "publish");
    const saved = await persist("publish");
    if (saved) {
      try {
        const published = await publishResource(token, saved.id, at ?? null);
        setResource(published);
        setScheduleOpen(false);
        showToast({
          title: at ? "Scheduled" : "Published",
          description: at ? `It goes live ${formatDateTime(at)}.` : "It's live on the website now.",
          tone: "success",
        });
      } catch (error) {
        applyServerError(error);
      }
      // Only once everything is done, so the edit page never shows a half-finished state.
      if (isNew) navigate(`/resources/${saved.id}/edit`, { replace: true });
    }
    setBusy(null);
  };

  const handleLifecycle = async (action: "unpublish" | "archive" | "restore") => {
    if (!token || !resource) return;
    setBusy("status");
    try {
      const fn = action === "unpublish" ? unpublishResource : action === "archive" ? archiveResource : restoreResource;
      const next = await fn(token, resource.id);
      setResource(next);
      showToast({
        title: action === "unpublish" ? "Moved back to drafts" : action === "archive" ? "Archived" : "Restored as a draft",
        tone: "success",
      });
    } catch (error) {
      showToast({ title: "That didn't work", description: describeResourceError(error, "Please try again."), tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  // --- render ---------------------------------------------------------------

  if (isLoading) return <AdminPageSkeleton blocks={4} />;
  if (loadError) {
    return (
      <div className="space-y-4">
        <AdminDetailHeader eyebrow="Resources" title="Resource" backRoute="/resources/library" backLabel="Library" />
        <ErrorState description={loadError} onRetry={() => void load()} />
      </div>
    );
  }

  if (!draft || !config) {
    // Step one of a new resource: the kind decides which fields follow.
    return (
      <div className="space-y-5">
        <AdminDetailHeader
          eyebrow="Resources"
          title="New resource"
          description="What are you making? You'll only see the fields that type needs."
          backRoute="/resources/library"
          backLabel="Library"
        />
        {readOnly ? <InlineAlert tone="warning">{access.manageDenied}</InlineAlert> : null}
        <KindPicker
          onPick={(kind) => {
            const fresh = emptyDraft(kind, searchParams.get("title") ?? "");
            setDraft(fresh);
            setSavedSnapshot(JSON.stringify(emptyDraft(kind, "")));
          }}
        />
      </div>
    );
  }

  const usesVideo = config.video !== "none";
  const primaryLabel =
    status === "published" || status === "scheduled" ? "Save changes" : "Publish now";

  return (
    <div className="space-y-4">
      <AdminDetailHeader
        eyebrow="Resources"
        title={isNew ? `New ${config.label.toLowerCase()}` : draft.title || "Untitled resource"}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatePill label={STATUS_LABELS[status]} tone={STATUS_TONES[status]} />
            <span>{config.label}</span>
            {status === "scheduled" && resource?.publishedAt ? <span>Goes live {formatDateTime(resource.publishedAt)}</span> : null}
            {resource?.updatedAt ? <span>Saved {formatDateTime(resource.updatedAt)}</span> : null}
            {isDirty && !readOnly ? <span className="text-warning-text">Unsaved changes</span> : null}
          </span>
        }
        backRoute="/resources/library"
        backLabel="Library"
        actions={
          <>
            {resource ? (
              <HeaderActionButton
                variant="secondary"
                leftIcon={<Eye className="size-4" />}
                onClick={() => navigate(`/resources/${resource.id}/preview`)}
                title="The last saved version, as the site will render it"
              >
                Saved preview
              </HeaderActionButton>
            ) : null}
            {resource && status === "published" ? (
              <HeaderActionButton
                variant="secondary"
                leftIcon={<ExternalLink className="size-4" />}
                onClick={() => window.open(publicResourceUrl(resource.slug), "_blank", "noopener")}
              >
                Open on site
              </HeaderActionButton>
            ) : null}
            {!readOnly && status !== "archived" ? (
              <>
                {status === "draft" ? (
                  <HeaderActionButton
                    variant="secondary"
                    leftIcon={<Save className="size-4" />}
                    onClick={() => void handleSave()}
                    isLoading={busy === "save"}
                    disabled={busy !== null}
                  >
                    Save draft
                  </HeaderActionButton>
                ) : null}
                <HeaderActionButton
                  leftIcon={status === "draft" ? <Rocket className="size-4" /> : <Save className="size-4" />}
                  onClick={() => void (status === "draft" ? handlePublish() : handleSave())}
                  isLoading={busy === "publish" || (status !== "draft" && busy === "save")}
                  disabled={busy !== null}
                >
                  {primaryLabel}
                </HeaderActionButton>
              </>
            ) : null}
          </>
        }
      />

      {readOnly ? <InlineAlert tone="warning">{access.manageDenied}</InlineAlert> : null}
      {status === "archived" ? (
        <InlineAlert tone="warning">
          This resource is archived and hidden from the site. Restore it to drafts to edit and publish it again.
        </InlineAlert>
      ) : null}
      {formError ? <InlineAlert tone="danger">{formError}</InlineAlert> : null}

      <div role="tablist" aria-label="Editor view" className="inline-flex h-8 items-center gap-0.5 rounded-control bg-navHover p-0.5 max-sm:h-11 max-sm:p-1">
        {(
          [
            { value: "edit", label: "Edit", icon: <PencilLine className="size-3.5" aria-hidden /> },
            { value: "preview", label: "Live preview", icon: <Eye className="size-3.5" aria-hidden /> },
          ] as const
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={view === option.value}
            onClick={() => setView(option.value)}
            className={clsx(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors max-sm:h-9 max-sm:text-[13.5px]",
              view === option.value ? "bg-surface text-ink shadow-[0_0_0_1px_theme(colors.line)]" : "text-textMuted hover:text-ink",
            )}
          >
            {option.icon}
            {option.label}
          </button>
        ))}
      </div>

      {view === "preview" && previewModel ? (
        <section className="rounded-card border border-line bg-surface">
          <div className="border-b border-warning/30 bg-warning-soft px-4 py-2 text-[13px] font-medium text-warning-text">
            Live preview of your unsaved edits — not public. Related resources and view counts appear on the saved preview.
          </div>
          <div className="px-4 py-8 sm:px-8">
            <ResourcePreviewView model={previewModel} />
          </div>
        </section>
      ) : (
        <fieldset disabled={readOnly || status === "archived"} className="grid grid-cols-1 min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          {/* ---------------- main column ---------------- */}
          <div className="min-w-0 space-y-4">
            <Panel title="Basics">
              <FormField label="Title" required error={errors.title} helper={<CharCount value={draft.title} max={LIMITS.title} />}>
                <input
                  className="app-input text-[15px] font-medium"
                  value={draft.title}
                  placeholder={draft.kind === "video" ? "e.g. Setting up your first store" : "e.g. How vouchers work"}
                  onChange={(event) => update({ title: event.target.value })}
                />
              </FormField>
              <FormField
                label="Web address"
                required
                error={errors.slug}
                helper={
                  <span className="break-all">
                    /resources/{draft.slug || "…"}
                    {!draft.slugEdited ? " — follows the title until you edit it" : ""}
                    {status === "published" ? ". Changing it breaks links people already have." : ""}
                  </span>
                }
              >
                <div className="flex gap-2">
                  <input
                    className="app-input font-mono text-[13px]"
                    value={draft.slug}
                    onChange={(event) => update({ slug: event.target.value.toLowerCase(), slugEdited: true })}
                  />
                  {draft.slugEdited ? (
                    <Button variant="ghost" onClick={() => update({ slug: slugify(draft.title), slugEdited: status === "published" })}>
                      From title
                    </Button>
                  ) : null}
                </div>
              </FormField>
              <FormField
                label="Summary"
                required
                error={errors.summary}
                helper={
                  <span className="flex justify-between gap-2">
                    <span>One or two sentences. Shown on cards, in search and under the title.</span>
                    <CharCount value={draft.summary} max={LIMITS.summary} />
                  </span>
                }
              >
                <textarea
                  className="app-textarea"
                  rows={2}
                  value={draft.summary}
                  placeholder="What will someone learn or be able to do?"
                  onChange={(event) => update({ summary: event.target.value })}
                />
              </FormField>
              <FormField
                label="Cover image"
                optional
                error={errors.coverImageUrl}
                helper={usesVideo ? "Used on cards. Without one, the video thumbnail is used." : "Used on cards and at the top of the page. 16:9 works best."}
              >
                <ImageField value={draft.coverImageUrl} onChange={(url) => update({ coverImageUrl: url })} disabled={readOnly} />
              </FormField>
            </Panel>

            {usesVideo ? (
              <Panel
                title="Video"
                description={config.video === "required" ? "Required before publishing." : "Optional for this type."}
              >
                <VideoSourceField
                  draft={draft}
                  onChange={update}
                  guideVideos={guideVideos}
                  guideVideosError={guideVideosError}
                  error={errors.video}
                  disabled={readOnly}
                  optional={config.video === "optional"}
                />
              </Panel>
            ) : null}

            <Panel
              title={draft.kind === "video" ? "Notes under the video" : draft.kind === "faq" ? "Questions" : "Content"}
              description={
                config.body === "optional"
                  ? "Optional — steps or key points that go with the video."
                  : `About ${estimateReadingMinutes(draft.body)} min read.`
              }
            >
              {errors.body ? <p className="text-[12.5px] text-danger-text">{errors.body}</p> : null}
              <BlockEditor
                blocks={draft.body}
                onChange={(body) => update({ body })}
                allowed={config.blocks}
                issues={blockIssues}
                disabled={readOnly || status === "archived"}
              />
            </Panel>

            <Panel title="Call to action" description="An optional button that takes people to the feature this resource explains.">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">Show a button</p>
                  <p className="mt-0.5 text-[13px] text-textMuted">
                    The site only links people who can use the destination; everyone else is told what they need (sign in, or apply to sell).
                  </p>
                </div>
                <Toggle checked={draft.ctaEnabled} onChange={(ctaEnabled) => update({ ctaEnabled })} label="Show a button" disabled={readOnly} />
              </div>
              {draft.ctaEnabled ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FormField label="Button label" required>
                    <input
                      className="app-input"
                      value={draft.ctaLabel}
                      placeholder="e.g. Create a voucher"
                      onChange={(event) => update({ ctaLabel: event.target.value })}
                    />
                  </FormField>
                  <FormField label="Goes to" required helper="A page on Odos like /seller/vouchers, or an https:// address.">
                    <input
                      className="app-input font-mono text-[13px]"
                      value={draft.ctaHref}
                      placeholder="/seller/vouchers"
                      onChange={(event) => update({ ctaHref: event.target.value })}
                    />
                  </FormField>
                  <FormField
                    label="Who can use it"
                    className="sm:col-span-2"
                    helper={CTA_REQUIREMENT_OPTIONS.find((option) => option.value === draft.ctaRequires)?.hint}
                  >
                    <select
                      className="app-select"
                      value={draft.ctaRequires}
                      onChange={(event) => update({ ctaRequires: event.target.value as ResourceDraft["ctaRequires"] })}
                    >
                      {CTA_REQUIREMENT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
              ) : null}
              {errors.cta ? <p className="text-[12.5px] text-danger-text">{errors.cta}</p> : null}
            </Panel>

            <Panel
              title="Related resources"
              description="Hand-pick what to show next, in order. The site tops it up from the same category, tags and type (up to 6)."
            >
              <ResourcePicker
                value={draft.relatedIds}
                onChange={(relatedIds) => update({ relatedIds })}
                excludeId={resource?.id}
                max={6}
                disabled={readOnly || status === "archived"}
                emptyHint="None picked — the site chooses related resources automatically."
              />
            </Panel>
          </div>

          {/* ---------------- side column ---------------- */}
          <div className="min-w-0 space-y-4">
            <Panel title="Publishing">
              <div className="space-y-1 text-[13.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-textMuted">Status</span>
                  <StatePill label={STATUS_LABELS[status]} tone={STATUS_TONES[status]} />
                </div>
                {resource?.publishedAt && status !== "draft" ? (
                  <div className="flex items-center justify-between">
                    <span className="text-textMuted">{status === "scheduled" ? "Goes live" : "Published"}</span>
                    <span className="text-ink">{formatDateTime(resource.publishedAt)}</span>
                  </div>
                ) : null}
                {resource?.createdBy ? (
                  <div className="flex items-center justify-between">
                    <span className="text-textMuted">Created by</span>
                    <span className="text-ink">{resource.createdBy}</span>
                  </div>
                ) : null}
              </div>
              {!readOnly ? (
                <div className="flex flex-wrap gap-2">
                  {status === "draft" ? (
                    <Button variant="secondary" leftIcon={<CalendarClock className="size-4" />} onClick={() => setScheduleOpen(true)} disabled={busy !== null}>
                      Schedule…
                    </Button>
                  ) : null}
                  {status === "published" || status === "scheduled" ? (
                    <Button variant="secondary" onClick={() => void handleLifecycle("unpublish")} isLoading={busy === "status"} disabled={busy !== null}>
                      {status === "scheduled" ? "Cancel schedule" : "Unpublish"}
                    </Button>
                  ) : null}
                  {resource && status !== "archived" ? (
                    <Button variant="ghost" onClick={() => void handleLifecycle("archive")} disabled={busy !== null}>
                      Archive
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Panel>

            <Panel title="Type">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{config.label}</p>
                  <p className="text-[12.5px] text-textMuted">Listed under “{config.publicLabel}”</p>
                </div>
                <Button variant="ghost" onClick={() => setKindPickerOpen(true)}>
                  Change
                </Button>
              </div>
            </Panel>

            <Panel title="Who it's for" description="Used to recommend it to the right people and in filters. Published resources are readable by anyone unless members-only.">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Audiences">
                {AUDIENCE_OPTIONS.map((option) => {
                  const checked = draft.audiences.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={checked}
                      title={option.hint}
                      onClick={() => {
                        let next: ResourceAudience[];
                        if (option.value === "everyone") next = checked ? [] : ["everyone"];
                        else {
                          const rest = draft.audiences.filter((entry) => entry !== "everyone" && entry !== option.value);
                          next = checked ? rest : [...rest, option.value];
                        }
                        update({ audiences: next });
                      }}
                      className={clsx(
                        "inline-flex h-8 items-center rounded-full border px-3 text-[13px] font-medium transition-colors max-sm:h-10 max-sm:px-3.5",
                        checked ? "border-ink bg-ink text-white" : "border-lineStrong bg-surface text-ink hover:bg-surfaceMuted",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {errors.audiences ? <p className="text-[12.5px] text-danger-text">{errors.audiences}</p> : null}
              <div className="flex items-start justify-between gap-4 border-t border-lineSoft pt-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">Members only</p>
                  <p className="mt-0.5 text-[12.5px] text-textMuted">
                    Only signed-in people in the chosen audiences can open it. Others see the card and are asked to sign in.
                  </p>
                </div>
                <Toggle checked={draft.isMembersOnly} onChange={(isMembersOnly) => update({ isMembersOnly })} label="Members only" disabled={readOnly} />
              </div>
            </Panel>

            <Panel title="Organise">
              <FormField label="Category" required error={errors.categoryId} helper={categories?.length === 0 ? "No categories yet — add them in the Categories tab." : undefined}>
                <select className="app-select" value={draft.categoryId} onChange={(event) => update({ categoryId: event.target.value })}>
                  <option value="">{categories ? "Choose a category…" : "Loading…"}</option>
                  {categories?.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.title}
                      {category.isActive ? "" : " (inactive)"}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Tags" optional error={errors.tags} helper={`Up to ${LIMITS.tags}. Help search and related resources.`}>
                <TagInput value={draft.tags} onChange={(tags) => update({ tags })} disabled={readOnly} />
              </FormField>
              <FormField
                label="Odos feature"
                optional={!config.featureKeyProminent}
                error={errors.featureKey}
                helper="The feature this is about, e.g. vouchers or saved-stores. Groups resources about one feature."
              >
                <input
                  className="app-input font-mono text-[13px]"
                  list="resource-feature-keys"
                  value={draft.featureKey}
                  placeholder="vouchers"
                  onChange={(event) => update({ featureKey: event.target.value.toLowerCase() })}
                />
                <datalist id="resource-feature-keys">
                  {FEATURE_KEY_SUGGESTIONS.map((key) => (
                    <option key={key} value={key} />
                  ))}
                </datalist>
              </FormField>
              <div className="flex items-start justify-between gap-4 border-t border-lineSoft pt-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">Featured</p>
                  <p className="mt-0.5 text-[12.5px] text-textMuted">Eligible for the hub's Featured row and highlighted in lists.</p>
                </div>
                <Toggle checked={draft.isFeatured} onChange={(isFeatured) => update({ isFeatured })} label="Featured" disabled={readOnly} />
              </div>
            </Panel>
          </div>
        </fieldset>
      )}

      {status === "archived" && !readOnly ? (
        <div>
          <Button variant="secondary" onClick={() => void handleLifecycle("restore")} isLoading={busy === "status"}>
            Restore to drafts
          </Button>
        </div>
      ) : null}

      <Modal
        open={scheduleOpen}
        title="Schedule publishing"
        description="It is saved now and goes live on the website at the time you pick (your local time)."
        onClose={() => (busy ? undefined : setScheduleOpen(false))}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setScheduleOpen(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button
              leftIcon={<CalendarClock className="size-4" />}
              isLoading={busy === "schedule"}
              disabled={!scheduleAt || Date.parse(scheduleAt) <= Date.now()}
              onClick={() => void handlePublish(new Date(scheduleAt).toISOString())}
            >
              Schedule
            </Button>
          </div>
        }
      >
        <FormField
          label="Go live at"
          error={scheduleAt && Date.parse(scheduleAt) <= Date.now() ? "Pick a time in the future — or use Publish now." : undefined}
        >
          <input
            type="datetime-local"
            className="app-input"
            value={scheduleAt}
            min={defaultScheduleValue().slice(0, 16)}
            onChange={(event) => setScheduleAt(event.target.value)}
          />
        </FormField>
      </Modal>

      <Modal
        open={kindPickerOpen}
        size="xl"
        title="Change type"
        description="The content you've written is kept. Fields that don't apply to the new type are hidden and not saved."
        onClose={() => setKindPickerOpen(false)}
      >
        <KindPicker
          value={draft.kind}
          onPick={(kind) => {
            update({ kind });
            setKindPickerOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}

export default ResourceEditorPage;

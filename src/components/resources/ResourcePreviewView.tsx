import { ArrowRight, Clock, Eye, Lock, PlayCircle, ThumbsUp } from "lucide-react";

import { ResourceBlocks, ResourcePlayer } from "@/components/resources/ResourceContent";
import type { ResourceBlock, ResourceCta, ResourceKind, ResourceSummary, ResourceVideo } from "@/types/resources";
import { formatDate } from "@/utils/format";
import { CTA_REQUIREMENT_OPTIONS, KIND_CONFIG, audienceLabel } from "@/utils/resources/resourceMeta";
import { formatDuration } from "@/utils/resources/videoSource";

export type PreviewModel = {
  kind: ResourceKind;
  title: string;
  summary: string;
  coverImageUrl: string | null;
  categoryTitle: string | null;
  tags: string[];
  audiences: string[];
  isMembersOnly: boolean;
  publishedAt: string | null;
  readingMinutes: number | null;
  video: ResourceVideo | null;
  cta: ResourceCta | null;
  body: ResourceBlock[];
  /** Resolved related resources, or just how many were picked when they cannot be resolved. */
  related: ResourceSummary[] | { count: number };
  stats?: { views: number; helpful: number; notHelpful: number };
};

/**
 * A faithful approximation of the public resource page: eyebrow, title,
 * summary, cover or player, body, the call to action and related resources.
 * Used by the editor's live preview and by the saved-version preview page.
 */
export function ResourcePreviewView({ model }: { model: PreviewModel }) {
  const config = KIND_CONFIG[model.kind];
  const hasVideo = Boolean(model.video && (model.video.embedUrl || model.video.videoUrl));
  const requirement = model.cta
    ? CTA_REQUIREMENT_OPTIONS.find((option) => option.value === model.cta?.requires)
    : null;
  const audience = model.audiences.includes("everyone") || model.audiences.length === 0
    ? "Everyone"
    : model.audiences.map(audienceLabel).join(" · ");

  return (
    <article className="mx-auto max-w-3xl">
      <p className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-accent">
        {config?.publicLabel ?? model.kind}
        {model.categoryTitle ? <span className="text-textMuted"> · {model.categoryTitle}</span> : null}
      </p>
      <h1 className="mt-2 font-display text-[28px] font-semibold leading-9 tracking-[-0.01em] text-ink sm:text-[34px] sm:leading-[42px]">
        {model.title || "Untitled resource"}
      </h1>
      {model.summary ? <p className="mt-3 text-[17px] leading-7 text-ink2">{model.summary}</p> : null}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-textMuted">
        <span>For {audience}</span>
        {model.isMembersOnly ? (
          <span className="inline-flex items-center gap-1">
            <Lock className="size-3.5" aria-hidden /> Members only
          </span>
        ) : null}
        {model.video?.durationSeconds ? (
          <span className="inline-flex items-center gap-1">
            <PlayCircle className="size-3.5" aria-hidden /> {formatDuration(model.video.durationSeconds)}
          </span>
        ) : model.readingMinutes ? (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden /> {model.readingMinutes} min read
          </span>
        ) : null}
        {model.publishedAt ? <span>{formatDate(model.publishedAt)}</span> : null}
        {model.stats ? (
          <>
            <span className="inline-flex items-center gap-1">
              <Eye className="size-3.5" aria-hidden /> {model.stats.views.toLocaleString()} views
            </span>
            <span className="inline-flex items-center gap-1">
              <ThumbsUp className="size-3.5" aria-hidden /> {model.stats.helpful.toLocaleString()} found it helpful
            </span>
          </>
        ) : null}
      </div>

      <div className="mt-6">
        {hasVideo ? (
          <ResourcePlayer
            title={model.title}
            embedUrl={model.video?.embedUrl}
            videoUrl={model.video?.videoUrl}
            thumbnailUrl={model.video?.thumbnailUrl ?? model.coverImageUrl}
          />
        ) : model.kind === "video" ? (
          <ResourcePlayer title={model.title} thumbnailUrl={model.coverImageUrl} />
        ) : model.coverImageUrl ? (
          <img src={model.coverImageUrl} alt="" className="aspect-[16/9] w-full rounded-card border border-line object-cover" />
        ) : null}
      </div>

      {model.body.length > 0 || model.kind !== "video" ? (
        <div className="mt-8">
          <ResourceBlocks blocks={model.body} />
        </div>
      ) : null}

      {model.cta ? (
        <div className="mt-8 flex flex-col gap-3 rounded-card border border-line bg-surfaceMuted px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 text-[13px] text-textMuted">
            <p>
              Goes to <code className="rounded bg-surface px-1 text-ink2">{model.cta.href}</code>
            </p>
            {requirement && requirement.value !== "none" ? <p className="mt-0.5">{requirement.label} only. {requirement.hint}</p> : null}
          </div>
          <span className="inline-flex h-10 shrink-0 items-center gap-2 rounded-control bg-accent px-4 text-sm font-medium text-white">
            {model.cta.label}
            <ArrowRight className="size-4" aria-hidden />
          </span>
        </div>
      ) : null}

      {model.tags.length > 0 ? (
        <div className="mt-6 flex flex-wrap gap-1.5">
          {model.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-navSelected px-2.5 py-0.5 text-[12.5px] text-ink2">
              #{tag}
            </span>
          ))}
        </div>
      ) : null}

      <section className="mt-10 border-t border-lineSoft pt-6">
        <h2 className="font-display text-lg font-semibold text-ink">Keep exploring</h2>
        {Array.isArray(model.related) ? (
          model.related.length === 0 ? (
            <p className="mt-2 text-[13.5px] text-textMuted">
              No related resources yet — the site fills this from the same category, tags and type once more are published.
            </p>
          ) : (
            <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {model.related.map((item) => (
                <li key={item.id} className="flex gap-3 rounded-card border border-line bg-surface p-3">
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-control bg-surfaceMuted">
                    {item.coverImageUrl || item.video?.thumbnailUrl ? (
                      <img src={item.coverImageUrl ?? item.video?.thumbnailUrl ?? ""} alt="" className="size-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] text-textMuted">{KIND_CONFIG[item.kind]?.publicLabel ?? item.kind}</p>
                    <p className="line-clamp-2 text-[13.5px] font-medium text-ink">{item.title}</p>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          <p className="mt-2 text-[13.5px] text-textMuted">
            {model.related.count > 0
              ? `${model.related.count} hand-picked resource${model.related.count === 1 ? "" : "s"} first, then the site adds more from the same category, tags and type.`
              : "The site picks related resources from the same category, tags and type."}
          </p>
        )}
      </section>
    </article>
  );
}

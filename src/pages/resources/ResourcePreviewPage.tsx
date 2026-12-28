import { ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { describeResourceError, getResource, getResourcePreview } from "@/api/resourcesApi";
import { AdminDetailHeader, AdminPageSkeleton, HeaderActionButton } from "@/components/admin/AdminShell";
import { StatePill } from "@/components/directory/StatePill";
import { ResourcePreviewView } from "@/components/resources/ResourcePreviewView";
import { ErrorState } from "@/components/ui/ErrorState";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { AdminResource, ResourceDetail } from "@/types/resources";
import { formatDateTime } from "@/utils/format";
import { STATUS_LABELS, STATUS_TONES, displayStatus } from "@/utils/resources/resourceMeta";
import { publicResourceUrl } from "@/utils/resources/storefront";

/**
 * The last saved version of a resource, rendered by the server's preview
 * endpoint (so related resources are the ones the site would pick), in any
 * status. Clearly marked as not public.
 */
export function ResourcePreviewPage() {
  const { resourceId = "" } = useParams<{ resourceId: string }>();
  const { token } = useAdminAuth();
  const [detail, setDetail] = useState<ResourceDetail | null>(null);
  const [resource, setResource] = useState<AdminResource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      const [preview, admin] = await Promise.all([
        getResourcePreview(token, resourceId),
        getResource(token, resourceId).catch(() => null),
      ]);
      setDetail(preview);
      setResource(admin);
    } catch (loadError) {
      setError(describeResourceError(loadError, "Couldn't load the preview."));
    } finally {
      setIsLoading(false);
    }
  }, [token, resourceId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (isLoading) return <AdminPageSkeleton blocks={3} />;

  const status = resource ? displayStatus(resource.status, resource.publishedAt) : null;

  return (
    <div className="space-y-4">
      <AdminDetailHeader
        eyebrow="Resources"
        title={detail ? `Preview: ${detail.title}` : "Preview"}
        description={
          status ? (
            <span className="inline-flex flex-wrap items-center gap-x-3">
              <StatePill label={STATUS_LABELS[status]} tone={STATUS_TONES[status]} />
              {resource?.updatedAt ? <span>Last saved {formatDateTime(resource.updatedAt)}</span> : null}
            </span>
          ) : undefined
        }
        backRoute={`/resources/${resourceId}/edit`}
        backLabel={"Back to editor"}
        onRefresh={() => void load()}
        actions={
          <>
            {status === "published" && detail ? (
              <HeaderActionButton
                variant="secondary"
                leftIcon={<ExternalLink className="size-4" />}
                onClick={() => window.open(publicResourceUrl(detail.slug), "_blank", "noopener")}
              >
                Open on site
              </HeaderActionButton>
            ) : null}
          </>
        }
      />

      {error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : detail ? (
        <section className="overflow-hidden rounded-card border border-line bg-surface">
          <div className="border-b border-warning/30 bg-warning-soft px-4 py-2 text-[13px] font-medium text-warning-text" role="note">
            Preview — not public.{" "}
            {status === "published"
              ? "This is the version visitors see now."
              : status === "scheduled"
                ? `Visitors will see this from ${resource?.publishedAt ? formatDateTime(resource.publishedAt) : "the scheduled time"}.`
                : "Visitors can't see this until it is published."}
          </div>
          <div className="px-4 py-8 sm:px-8 sm:py-10">
            <ResourcePreviewView
              model={{
                kind: detail.kind,
                title: detail.title,
                summary: detail.summary,
                coverImageUrl: detail.coverImageUrl,
                categoryTitle: detail.category?.title ?? null,
                tags: detail.tags,
                audiences: detail.audiences,
                isMembersOnly: detail.isMembersOnly,
                publishedAt: detail.publishedAt,
                readingMinutes: detail.readingMinutes,
                video: detail.video,
                cta: detail.cta,
                body: detail.body,
                related: detail.related,
                stats: detail.stats,
              }}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default ResourcePreviewPage;

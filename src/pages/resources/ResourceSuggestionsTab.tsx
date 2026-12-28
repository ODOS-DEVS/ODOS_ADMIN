import { CheckCircle2, CircleSlash, ClipboardList, FilePlus2, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  describeResourceError,
  isNotDeployed,
  listResourceSuggestions,
  updateResourceSuggestion,
} from "@/api/resourcesApi";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { RowMenu, type RowMenuItem } from "@/components/ui/RowMenu";
import { TableSkeleton } from "@/components/ui/TableSkeleton";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useResourceAccess } from "@/hooks/useResourceAccess";
import { useToast } from "@/hooks/useToast";
import type { ResourceSuggestion, SuggestionStatus } from "@/types/resources";
import { formatDate } from "@/utils/format";
import {
  SUGGESTION_STATUS_LABELS,
  SUGGESTION_STATUS_TONES,
  audienceLabel,
} from "@/utils/resources/resourceMeta";

type Filter = SuggestionStatus | "all";

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "new", label: "New" },
  { value: "planned", label: "Planned" },
  { value: "done", label: "Done" },
  { value: "dismissed", label: "Dismissed" },
  { value: "all", label: "All" },
];

/**
 * Topics people asked for from the public hub ("Can't find it? Suggest a
 * topic"). New → planned → done, or dismissed. Planning one is usually
 * followed by writing it, so that is one click away.
 */
export function ResourceSuggestionsTab() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { canManage } = useResourceAccess();
  const [filter, setFilter] = useState<Filter>("new");
  const [items, setItems] = useState<ResourceSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notDeployed, setNotDeployed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    setItems(null);
    try {
      setItems(await listResourceSuggestions(token, filter === "all" ? "" : filter));
    } catch (loadError) {
      if (isNotDeployed(loadError)) setNotDeployed(true);
      else setError(describeResourceError(loadError, "Couldn't load suggestions."));
    }
  }, [token, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (suggestion: ResourceSuggestion, status: SuggestionStatus) => {
    if (!token) return;
    setBusyId(suggestion.id);
    try {
      const updated = (await updateResourceSuggestion(token, suggestion.id, status)) ?? { ...suggestion, status };
      setItems((current) =>
        (current ?? [])
          .map((item) => (item.id === updated.id ? updated : item))
          // Leaves the filtered view once it no longer matches.
          .filter((item) => filter === "all" || item.status === filter),
      );
      showToast({ title: `Marked ${SUGGESTION_STATUS_LABELS[status].toLowerCase()}`, tone: "success" });
    } catch (updateError) {
      showToast({ title: "That didn't work", description: describeResourceError(updateError, "Please try again."), tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const createFrom = (suggestion: ResourceSuggestion) => {
    const params = new URLSearchParams({ title: suggestion.topic.slice(0, 160) });
    navigate(`/resources/new?${params.toString()}`);
    if (suggestion.status === "new") void setStatus(suggestion, "planned");
  };

  const menuFor = (suggestion: ResourceSuggestion): RowMenuItem[] => {
    const items: RowMenuItem[] = [];
    if (suggestion.status !== "planned") {
      items.push({ key: "planned", label: "Mark planned", icon: <ClipboardList />, onSelect: () => void setStatus(suggestion, "planned") });
    }
    if (suggestion.status !== "done") {
      items.push({ key: "done", label: "Mark done", icon: <CheckCircle2 />, onSelect: () => void setStatus(suggestion, "done") });
    }
    if (suggestion.status === "done" || suggestion.status === "dismissed") {
      items.push({ key: "reopen", label: "Reopen as new", icon: <RotateCcw />, onSelect: () => void setStatus(suggestion, "new") });
    }
    if (suggestion.status !== "dismissed") {
      items.push({ key: "dismiss", label: "Dismiss", icon: <CircleSlash />, tone: "danger", onSelect: () => void setStatus(suggestion, "dismissed") });
    }
    return items;
  };

  if (notDeployed) {
    return (
      <section className="rounded-card border border-line bg-surface">
        <EmptyState title="Resources isn't switched on for this server yet" description="Suggestions from the public hub appear here once the Resources API is deployed." />
      </section>
    );
  }

  return (
    <section className="min-w-0 rounded-card border border-line bg-surface">
      <header className="px-4 py-3">
        <h2 className="font-display text-base font-semibold leading-6 text-ink">
          Suggestions
          {items ? <span className="ml-2 text-[13px] font-normal tabular-nums text-textMuted">{items.length}</span> : null}
        </h2>
        <p className="mt-0.5 text-[13px] text-textMuted">
          Topics people asked for on the Resources page. Pair these with searches that found nothing (Analytics) to see what's missing.
        </p>
      </header>
      <div className="px-4">
        <SegmentedTabs tabs={FILTERS} value={filter} onChange={setFilter} ariaLabel="Filter suggestions by status" />
      </div>

      {error ? (
        <div className="p-4">
          <ErrorState description={error} onRetry={() => void load()} />
        </div>
      ) : !items ? (
        <TableSkeleton rows={4} label="Loading suggestions…" />
      ) : items.length === 0 ? (
        <EmptyState
          title={filter === "new" ? "No new suggestions" : "Nothing here"}
          description={filter === "new" ? "When people suggest a topic on the Resources page, it lands here." : "Try another status."}
        />
      ) : (
        <ul className="divide-y divide-lineSoft">
          {items.map((suggestion) => (
            <li key={suggestion.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-ink">
                  {suggestion.topic}
                  {suggestion.count && suggestion.count > 1 ? (
                    <span className="ml-2 text-[12.5px] font-normal text-textMuted">asked {suggestion.count} times</span>
                  ) : null}
                </p>
                {suggestion.details ? <p className="mt-1 whitespace-pre-line text-[13.5px] text-ink2">{suggestion.details}</p> : null}
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-[12.5px] text-textMuted">
                  <StatePill label={SUGGESTION_STATUS_LABELS[suggestion.status]} tone={SUGGESTION_STATUS_TONES[suggestion.status]} className="text-[12.5px]" />
                  {suggestion.audience ? <span>From {audienceLabel(suggestion.audience).toLowerCase()}</span> : null}
                  {suggestion.createdAt ? <span>{formatDate(suggestion.createdAt)}</span> : null}
                </p>
              </div>
              {canManage ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  {suggestion.status !== "dismissed" && suggestion.status !== "done" ? (
                    <Button variant="secondary" leftIcon={<FilePlus2 className="size-4" />} onClick={() => createFrom(suggestion)}>
                      Create resource
                    </Button>
                  ) : null}
                  {busyId === suggestion.id ? (
                    <span className="mx-2 size-4 animate-spin rounded-full border-2 border-lineStrong border-t-ink2" role="status" aria-label="Working" />
                  ) : (
                    <RowMenu items={menuFor(suggestion)} label={`Actions for ${suggestion.topic}`} />
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default ResourceSuggestionsTab;

import { Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { describeResourceError, listAllResources } from "@/api/resourcesApi";
import { SortableList } from "@/components/resources/SortableList";
import { StatePill } from "@/components/directory/StatePill";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { AdminResource } from "@/types/resources";
import { STATUS_LABELS, STATUS_TONES, displayStatus, kindLabel } from "@/utils/resources/resourceMeta";

/**
 * Pick resources and put them in order — related resources on the editor,
 * hand-picked homepage rows. Archived resources are not offered; anything
 * picked that is not published is flagged, because the site only shows
 * published ones.
 */
export function ResourcePicker({
  value,
  onChange,
  excludeId,
  max = 12,
  disabled = false,
  emptyHint = "Nothing picked yet.",
}: {
  value: string[];
  onChange: (next: string[]) => void;
  excludeId?: string;
  max?: number;
  disabled?: boolean;
  emptyHint?: string;
}) {
  const { token } = useAdminAuth();
  const [all, setAll] = useState<AdminResource[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    listAllResources(token)
      .then((items) => {
        if (!cancelled) setAll(items);
      })
      .catch((loadError) => {
        if (!cancelled) setError(describeResourceError(loadError, "Couldn't load resources to pick from."));
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const byId = useMemo(() => new Map((all ?? []).map((resource) => [resource.id, resource])), [all]);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!all || !needle) return [];
    return all
      .filter(
        (resource) =>
          resource.id !== excludeId &&
          resource.status !== "archived" &&
          !value.includes(resource.id) &&
          [resource.title, resource.slug, resource.featureKey ?? "", ...resource.tags].join(" ").toLowerCase().includes(needle),
      )
      .slice(0, 8);
  }, [all, query, value, excludeId]);

  const full = value.length >= max;

  return (
    <div className="space-y-2">
      {value.length === 0 ? (
        <p className="text-[13px] text-textMuted">{emptyHint}</p>
      ) : (
        <SortableList
          items={value}
          getId={(id) => id}
          onChange={onChange}
          disabled={disabled}
          itemLabel={(id) => byId.get(id)?.title ?? "resource"}
          renderItem={(id) => {
            const resource = byId.get(id);
            const status = resource ? displayStatus(resource.status, resource.publishedAt) : null;
            return (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium text-ink">
                    {resource?.title ?? (all ? "A resource that no longer exists" : "Loading…")}
                  </p>
                  {resource ? (
                    <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-textMuted">
                      {kindLabel(resource.kind)}
                      {status && status !== "published" ? (
                        <StatePill label={`${STATUS_LABELS[status]} — hidden until published`} tone={STATUS_TONES[status]} className="text-[12.5px]" />
                      ) : null}
                    </p>
                  ) : null}
                </div>
                {!disabled ? (
                  <button
                    type="button"
                    onClick={() => onChange(value.filter((entry) => entry !== id))}
                    className="max-sm:size-10 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-textMuted hover:bg-danger-soft hover:text-danger-text"
                    aria-label={`Remove ${resource?.title ?? "resource"}`}
                    title="Remove"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                ) : null}
              </div>
            );
          }}
        />
      )}

      {!disabled ? (
        <div className="space-y-1.5">
          <SearchInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={full ? `${max} is the most you can pick` : "Search resources to add…"}
            disabled={full || (!all && !error)}
          />
          {error ? <p className="text-[12.5px] text-danger-text">{error}</p> : null}
          {query.trim() && all && matches.length === 0 ? (
            <p className="text-[12.5px] text-textMuted">No matching resources.</p>
          ) : null}
          {matches.length > 0 ? (
            <ul className="divide-y divide-lineSoft rounded-card border border-line bg-surface">
              {matches.map((resource) => (
                <li key={resource.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange([...value, resource.id]);
                      setQuery("");
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surfaceMuted"
                  >
                    <Plus className="size-4 shrink-0 text-textMuted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">{resource.title}</span>
                    <span className="shrink-0 text-[12.5px] text-textMuted">{kindLabel(resource.kind)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

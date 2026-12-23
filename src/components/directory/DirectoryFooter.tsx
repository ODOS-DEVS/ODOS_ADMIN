import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buildPageNumberSlots } from "@/utils/paginationUi";

export const PAGE_SIZE_OPTIONS = [12, 25, 50, 100];

/**
 * Pagination plus rows-per-page.
 *
 * `loadedLabel` says how many records are in hand rather than claiming a total
 * the API never returns — the list pages forward and does not report a count,
 * so "180 loaded" is true where "out of 180" would be a guess.
 */
export function DirectoryFooter({
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  hasMore,
  isLoading = false,
  loadedLabel,
}: {
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  hasMore: boolean;
  isLoading?: boolean;
  loadedLabel: string;
}) {
  const slots = buildPageNumberSlots(page, hasMore);
  // When the caller passes "per page, N matching" (the rows actually shown), read N back to show a plain range
  // ("1–13 of 13", or "of 100+" while more pages exist).
  const loaded = Number(/(\d+)\s+matching/.exec(loadedLabel)?.[1] ?? NaN);
  const range =
    Number.isFinite(loaded) && loaded > 0
      ? `${Math.min((page - 1) * pageSize + 1, loaded)}–${Math.min(page * pageSize, loaded)} of ${loaded.toLocaleString()}${hasMore ? "+" : ""}`
      : null;
  const canPrev = page > 1 && !isLoading;
  const canNext = hasMore && !isLoading;

  return (
    <div className="flex min-h-12 flex-col gap-2 border-t border-lineSoft px-4 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 text-[13px] text-textMuted">
        {range ? <span className="mr-2 tabular-nums text-ink2">{range}</span> : null}
        <span>{range ? "Rows" : "Showing"}</span>
        {onPageSizeChange ? (
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="app-select h-8 w-auto py-0 pl-2 pr-7 text-[13px] tabular-nums"
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        ) : (
          <span className="tabular-nums text-ink">{pageSize}</span>
        )}
        {range ? null : <span className="tabular-nums">{loadedLabel}</span>}
      </div>

      <nav className="flex flex-wrap items-center gap-1" aria-label="Pagination">
        <button
          type="button"
          disabled={!canPrev}
          onClick={() => onPageChange(page - 1)}
          className={clsx(
            "inline-flex h-8 items-center gap-1 rounded-control border border-lineStrong bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors max-sm:h-10",
            canPrev ? "hover:bg-surfaceMuted" : "cursor-not-allowed opacity-50",
          )}
        >
          <ChevronLeft className="size-4" aria-hidden />
          Previous
        </button>

        {slots.map((slot, index) =>
          slot === "ellipsis" ? (
            <span
              key={`ellipsis-${index}`}
              className="inline-flex size-8 items-center justify-center text-sm text-textSubtle"
            >
              …
            </span>
          ) : (
            <button
              key={slot}
              type="button"
              disabled={isLoading}
              onClick={() => onPageChange(slot)}
              aria-current={slot === page ? "page" : undefined}
              className={clsx(
                "inline-flex h-8 min-w-8 items-center justify-center rounded-control px-2 text-[13px] font-medium tabular-nums transition-colors max-sm:h-10 max-sm:min-w-10",
                slot === page
                  ? "bg-ink text-white"
                  : "text-ink2 hover:bg-navHover hover:text-ink",
                isLoading && "pointer-events-none opacity-60",
              )}
            >
              {slot}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={!canNext}
          onClick={() => onPageChange(page + 1)}
          className={clsx(
            "inline-flex h-8 items-center gap-1 rounded-control border border-lineStrong bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors max-sm:h-10",
            canNext ? "hover:bg-surfaceMuted" : "cursor-not-allowed opacity-50",
          )}
        >
          Next
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </nav>
    </div>
  );
}

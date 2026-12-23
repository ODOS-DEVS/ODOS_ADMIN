import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buildPageNumberSlots, formatPaginationRange } from "@/utils/paginationUi";

type TablePaginationProps = {
  page: number;
  pageSize: number;
  itemCount: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  isLoading?: boolean;
  summary?: string;
};

export function TablePagination({
  page,
  pageSize,
  itemCount,
  hasMore,
  onPageChange,
  isLoading = false,
  summary,
}: TablePaginationProps) {
  const pageSlots = buildPageNumberSlots(page, hasMore);
  const rangeLabel = summary ?? formatPaginationRange({ page, pageSize, itemCount });
  const canGoPrev = page > 1 && !isLoading;
  const canGoNext = hasMore && !isLoading;

  if (pageSlots.length === 0) {
    return null;
  }

  return (
    <div className="flex min-h-12 flex-col gap-2 border-t border-lineSoft px-4 py-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[13px] tabular-nums text-textMuted">{rangeLabel}</p>

      <nav className="flex items-center justify-end gap-1" aria-label="Pagination">
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={() => onPageChange(page - 1)}
          className={clsx(
            "inline-flex size-8 items-center justify-center rounded-control border border-lineStrong bg-surface text-ink transition-colors max-sm:size-10",
            canGoPrev ? "hover:bg-surfaceMuted" : "cursor-not-allowed opacity-50",
          )}
          aria-label="Previous page"
        >
          <ChevronLeft className="size-4" />
        </button>

        {pageSlots.map((slot, index) =>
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
                slot === page ? "bg-ink text-white" : "text-ink2 hover:bg-navHover hover:text-ink",
                isLoading && "pointer-events-none opacity-60",
              )}
            >
              {slot}
            </button>
          ),
        )}

        <button
          type="button"
          disabled={!canGoNext}
          onClick={() => onPageChange(page + 1)}
          className={clsx(
            "inline-flex size-8 items-center justify-center rounded-control border border-lineStrong bg-surface text-ink transition-colors max-sm:size-10",
            canGoNext ? "hover:bg-surfaceMuted" : "cursor-not-allowed opacity-50",
          )}
          aria-label="Next page"
        >
          <ChevronRight className="size-4" />
        </button>
      </nav>
    </div>
  );
}

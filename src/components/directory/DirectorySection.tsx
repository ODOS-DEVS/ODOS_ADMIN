import type { ReactNode } from "react";

import { DirectoryFooter } from "@/components/directory/DirectoryFooter";
import { DirectoryToolbar } from "@/components/directory/DirectoryToolbar";
import {
  DirectoryTable,
  type DirectoryColumn,
  type SortState,
} from "@/components/directory/DirectoryTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { TableSkeleton } from "@/components/ui/TableSkeleton";

export type DirectorySectionProps<T> = {
  /** Whole-row click, usually "open the detail page". */
  onRowClick?: (row: T) => void;
  cardTitle: string;
  count: number;
  listSummary?: string;
  cardAction?: ReactNode;
  columns: Array<DirectoryColumn<T>>;
  data: T[];
  keyExtractor: (row: T) => string;
  sort?: SortState;
  onSortChange?: (key: string) => void;
  selectedIds?: Set<string>;
  onToggleRow?: (id: string) => void;
  onToggleAll?: (ids: string[]) => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle: string;
  emptyDescription?: string;
  pagination?: {
    page: number;
    pageSize: number;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (size: number) => void;
    hasMore: boolean;
    isLoadingPage?: boolean;
    loadedLabel: string;
  };
  animationDelay?: number;
  /** Search field, filter selects and status tabs, shown inside the container. */
  search?: ReactNode;
  filters?: ReactNode;
  tabs?: ReactNode;
};

/**
 * One titled table card: heading with a live count, the table, and pagination.
 *
 * Split out of DirectoryPage so screens that legitimately show two lists —
 * flash sales and their nominations, campaigns and their opt-ins, the finance
 * ledger and its payments — can stack two of these and still match the
 * single-list directories exactly.
 */
export function DirectorySection<T>({
  cardTitle,
  count,
  listSummary,
  cardAction,
  columns,
  data,
  keyExtractor,
  sort,
  onSortChange,
  selectedIds,
  onToggleRow,
  onToggleAll,
  isLoading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyDescription,
  pagination,
  search,
  filters,
  tabs,
  onRowClick,
}: DirectorySectionProps<T>) {
  return (
    <section className="min-w-0 rounded-card border border-line bg-surface">
      <header
        className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
          tabs ? "" : "border-b border-lineSoft"
        }`}
      >
        <div className="min-w-0">
          <h2 className="font-display text-base font-semibold leading-6 text-ink">
            {cardTitle}
            <span className="ml-2 text-[13px] font-normal tabular-nums text-textMuted">{count}</span>
          </h2>
          {listSummary ? <p className="mt-0.5 text-[13px] text-textMuted">{listSummary}</p> : null}
        </div>
        {cardAction ? <div className="flex shrink-0 flex-wrap items-center gap-2">{cardAction}</div> : null}
      </header>

      {search || filters || tabs ? (
        <DirectoryToolbar search={search} filters={filters} trailing={tabs} />
      ) : null}

      {error ? (
        <div className="p-4 [&>[role=alert]]:border-0">
          <ErrorState description={error} onRetry={onRetry} />
        </div>
      ) : isLoading ? (
        <TableSkeleton label="Loading records…" />
      ) : (
        <>
          <DirectoryTable
            columns={columns}
            data={data}
            keyExtractor={keyExtractor}
            selectedIds={selectedIds}
            onToggleRow={onToggleRow}
            onToggleAll={onToggleAll}
            sort={sort}
            onSortChange={onSortChange}
            onRowClick={onRowClick}
            emptyState={
              <EmptyState
                title={emptyTitle}
                description={emptyDescription ?? "Clear the filters or try a different search."}
              />
            }
          />
          {pagination ? (
            <DirectoryFooter
              page={pagination.page}
              pageSize={pagination.pageSize}
              onPageChange={pagination.onPageChange}
              onPageSizeChange={pagination.onPageSizeChange}
              hasMore={pagination.hasMore}
              isLoading={pagination.isLoadingPage}
              loadedLabel={pagination.loadedLabel}
            />
          ) : null}
        </>
      )}
    </section>
  );
}

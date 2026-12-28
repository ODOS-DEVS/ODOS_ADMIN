import { InfiniteScrollSentinel } from "@/components/admin/InfiniteScrollSentinel";
import { formatPaginationRange } from "@/utils/paginationUi";

type TablePaginationProps = {
  page: number;
  pageSize: number;
  itemCount: number;
  hasMore: boolean;
  /** Called with `page + 1` when the footer scrolls into view. */
  onPageChange: (page: number) => void | Promise<unknown>;
  isLoading?: boolean;
  summary?: string;
};

/** Table footer that loads the next batch automatically on scroll. */
export function TablePagination({
  page,
  pageSize,
  itemCount,
  hasMore,
  onPageChange,
  isLoading = false,
  summary,
}: TablePaginationProps) {
  return (
    <InfiniteScrollSentinel
      hasMore={hasMore}
      isLoadingMore={isLoading}
      onLoadMore={() => onPageChange(page + 1)}
      summary={summary ?? formatPaginationRange({ page, pageSize, itemCount })}
    />
  );
}

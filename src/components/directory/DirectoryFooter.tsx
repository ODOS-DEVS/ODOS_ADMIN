import { InfiniteScrollSentinel } from "@/components/admin/InfiniteScrollSentinel";

/**
 * Directory list footer: the next batch loads on its own as the operator
 * scrolls, so there are no page numbers or "Load more" button.
 *
 * `onPageChange(page + 1)` asks for the next batch; when it returns a promise
 * that resolves `false` (or rejects) the footer shows "Try again".
 * `loadedLabel` says how many records are in hand rather than claiming a total
 * the API never returns ("180 loaded", "13 matching").
 */
export function DirectoryFooter({
  page,
  onPageChange,
  hasMore,
  isLoading = false,
  loadedLabel,
  error,
}: {
  page: number;
  /** Batch size; kept for call sites, the footer itself does not show it. */
  pageSize?: number;
  onPageChange: (page: number) => void | Promise<unknown>;
  hasMore: boolean;
  isLoading?: boolean;
  loadedLabel: string;
  error?: string | null;
}) {
  // Older call sites say "per page, 40 loaded"; there are no pages any more.
  const label = loadedLabel.replace(/^per page,\s*/i, "");
  const summary = hasMore ? `${label}, more as you scroll` : label;

  return (
    <InfiniteScrollSentinel
      hasMore={hasMore}
      isLoadingMore={isLoading}
      onLoadMore={() => onPageChange(page + 1)}
      summary={summary}
      error={error}
      endLabel="End of list"
    />
  );
}

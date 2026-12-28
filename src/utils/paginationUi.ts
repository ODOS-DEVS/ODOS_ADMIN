/**
 * Summary for a list that grows as you scroll: every row from the first is
 * on screen, so this is a count rather than a page range. `page` and
 * `pageSize` are accepted for older call sites and no longer change the text.
 */
export function formatPaginationRange({
  itemCount,
}: {
  page?: number;
  pageSize?: number;
  itemCount: number;
}) {
  if (itemCount === 0) {
    return "No records to show";
  }
  return `Showing ${itemCount.toLocaleString()}`;
}

import type { ReactNode } from "react";

/**
 * Tabs and the filter row. Sits INSIDE the table's container, between its
 * header and the table, so the controls read as belonging to that list.
 */
export function DirectoryToolbar({
  search,
  filters,
  trailing,
}: {
  search?: ReactNode;
  filters?: ReactNode;
  /** The status switcher (SegmentedTabs). Rendered as an underline tab row. */
  trailing?: ReactNode;
}) {
  return (
    <>
      {/* min-w-0 + overflow keeps a long tab strip scrolling inside the card
          instead of stretching the page past the viewport on a phone. */}
      {trailing ? <div className="min-w-0 max-w-full px-4">{trailing}</div> : null}
      {search || filters ? (
        <div
          role="group"
          aria-label="Filter by"
          className="flex flex-wrap items-center gap-2 border-b border-lineSoft px-4 py-3"
        >
          {search ? <div className="w-full sm:w-72">{search}</div> : null}
          {filters}
        </div>
      ) : null}
    </>
  );
}

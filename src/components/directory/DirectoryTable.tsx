import clsx from "clsx";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import type { ReactNode } from "react";

export type DirectoryColumn<T> = {
  key: string;
  header: string;
  className?: string;
  /** Set to make the header a sort control. The page owns the comparison. */
  sortable?: boolean;
  render: (row: T) => ReactNode;
};

export type SortState = { key: string; direction: "asc" | "desc" } | null;

type DirectoryTableProps<T> = {
  columns: Array<DirectoryColumn<T>>;
  data: T[];
  keyExtractor: (row: T) => string;
  /** Omit both selection props for a read-only table. */
  selectedIds?: Set<string>;
  onToggleRow?: (id: string) => void;
  onToggleAll?: (ids: string[]) => void;
  sort?: SortState;
  onSortChange?: (key: string) => void;
  emptyState?: ReactNode;
};

function SortIcon({ state }: { state: "asc" | "desc" | null }) {
  if (state === "asc") return <ChevronUp className="size-3.5" aria-hidden />;
  if (state === "desc") return <ChevronDown className="size-3.5" aria-hidden />;
  return <ChevronsUpDown className="size-3.5 opacity-40 group-hover:opacity-100" aria-hidden />;
}

/**
 * The directory table.
 *
 * Separate from DataTable because that one is shared by fifteen read-only
 * screens and has no notion of selection or sorting; widening it would push
 * those concerns onto every caller. Selection lives here, sorting is delegated
 * to the page so each directory can sort its own domain fields correctly.
 */
export function DirectoryTable<T>({
  columns,
  data,
  keyExtractor,
  selectedIds,
  onToggleRow,
  onToggleAll,
  sort,
  onSortChange,
  emptyState,
}: DirectoryTableProps<T>) {
  const selectable = Boolean(selectedIds && onToggleRow);
  const rowIds = data.map(keyExtractor);
  const allSelected = selectable && rowIds.length > 0 && rowIds.every((id) => selectedIds!.has(id));
  const someSelected = selectable && rowIds.some((id) => selectedIds!.has(id)) && !allSelected;

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    // Scrolls both ways inside the card so the header row can stick while a
    // long page of rows scrolls beneath it.
    <div className="overflow-x-auto lg:max-h-[calc(100dvh-11rem)] lg:overflow-auto lg:overscroll-contain">
      <table className="min-w-full text-[13.5px]">
        <thead className="sticky top-0 z-[1] bg-surface shadow-[inset_0_-1px_0_#dddbd5]">
          <tr>
            {selectable ? (
              <th scope="col" className="w-11 py-2 pl-4 pr-0">
                <input
                  type="checkbox"
                  aria-label={allSelected ? "Clear selection" : "Select all rows on this page"}
                  checked={allSelected}
                  ref={(node) => {
                    if (node) node.indeterminate = someSelected;
                  }}
                  onChange={() => onToggleAll?.(rowIds)}
                  className="size-4 cursor-pointer rounded-[4px] border-lineStrong accent-[#c23d0e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                />
              </th>
            ) : null}

            {columns.map((column) => {
              const sortState = sort?.key === column.key ? sort.direction : null;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    sortState === "asc"
                      ? "ascending"
                      : sortState === "desc"
                        ? "descending"
                        : undefined
                  }
                  className={clsx(
                    "h-9 whitespace-nowrap px-4 py-2 text-left text-[12.5px] font-medium text-textMuted",
                    "[&]:text-[12.5px] [&]:font-medium [&]:text-textMuted",
                    column.className,
                  )}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => onSortChange(column.key)}
                      className="group inline-flex items-center gap-1 rounded transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    >
                      {column.header}
                      <SortIcon state={sortState} />
                    </button>
                  ) : /^actions?$/i.test(column.header.trim()) ? (
                    <span className="sr-only">{column.header}</span>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-lineSoft bg-surface">
          {data.map((row) => {
            const id = keyExtractor(row);
            const isSelected = selectable && selectedIds!.has(id);
            return (
              <tr
                key={id}
                className={clsx(
                  "transition-colors",
                  isSelected ? "bg-accentSoft/60" : "hover:bg-surfaceMuted",
                )}
              >
                {selectable ? (
                  <td className="w-11 py-2.5 pl-4 pr-0 align-middle">
                    <input
                      type="checkbox"
                      aria-label={isSelected ? "Deselect row" : "Select row"}
                      checked={isSelected}
                      onChange={() => onToggleRow?.(id)}
                      className="size-4 cursor-pointer rounded-[4px] border-lineStrong accent-[#c23d0e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                    />
                  </td>
                ) : null}

                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={clsx(
                      "px-4 py-2.5 align-middle text-ink",
                      column.className,
                    )}
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

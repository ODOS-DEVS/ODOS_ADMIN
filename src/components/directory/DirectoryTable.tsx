import clsx from "clsx";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import type React from "react";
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
  /** Makes the whole row open its detail. Clicks on controls inside the row are ignored. */
  onRowClick?: (row: T) => void;
};

const ACTIONS_HEADER = /^actions?$/i;

/** True when the click started on something that already does its own thing. */
function fromInteractive(event: React.MouseEvent) {
  const target = event.target as HTMLElement;
  return Boolean(target.closest("a,button,input,select,textarea,label,[role='menu']"));
}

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
  onRowClick,
}: DirectoryTableProps<T>) {
  const selectable = Boolean(selectedIds && onToggleRow);
  const rowIds = data.map(keyExtractor);
  const allSelected = selectable && rowIds.length > 0 && rowIds.every((id) => selectedIds!.has(id));
  const someSelected = selectable && rowIds.some((id) => selectedIds!.has(id)) && !allSelected;

  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  const actionsColumn = columns.find((column) => ACTIONS_HEADER.test(column.header.trim()));
  const [primaryColumn, ...restColumns] = columns.filter((column) => column !== actionsColumn);

  return (
    <>
    {/* Phones: one stacked row per record, every field labelled. */}
    <ul className="divide-y divide-lineSoft bg-surface sm:hidden">
      {data.map((row) => {
        const id = keyExtractor(row);
        const isSelected = selectable && selectedIds!.has(id);
        return (
          <li
            key={id}
            onClick={onRowClick ? (event) => { if (!fromInteractive(event)) onRowClick(row); } : undefined}
            className={clsx(
              "flex gap-3 px-4 py-3",
              onRowClick && "cursor-pointer active:bg-surfaceMuted",
              isSelected && "bg-accentSoft/60",
            )}
          >
            {selectable ? (
              <input
                type="checkbox"
                aria-label={isSelected ? "Deselect row" : "Select row"}
                checked={isSelected}
                onChange={() => onToggleRow?.(id)}
                className="mt-1 size-4 shrink-0 cursor-pointer rounded-[4px] border-lineStrong accent-[#c23d0e]"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 text-[13.5px] text-ink">{primaryColumn?.render(row)}</div>
                {actionsColumn ? <div className="-mr-2 -mt-1 shrink-0">{actionsColumn.render(row)}</div> : null}
              </div>
              {restColumns.length > 0 ? (
                <dl className="mt-2 grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px]">
                  {restColumns.map((column) => (
                    <div key={column.key} className="contents">
                      <dt className="truncate text-textMuted">{column.header}</dt>
                      <dd className="min-w-0 text-ink [&_*]:text-left [&]:text-left">{column.render(row)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>

    {/* Tablet and up: the table. It scrolls sideways if it must; the header
        sticks under the topbar while the page scrolls (no nested scroll box). */}
    <div className="hidden overflow-x-auto sm:block xl:overflow-x-visible">
      <table className="min-w-full text-[13.5px]">
        <thead className="bg-surface shadow-[inset_0_-1px_0_#dddbd5] xl:sticky xl:top-14 xl:z-[2]">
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
                  ) : ACTIONS_HEADER.test(column.header.trim()) ? (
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
                onClick={onRowClick ? (event) => { if (!fromInteractive(event)) onRowClick(row); } : undefined}
                className={clsx(
                  "transition-colors",
                  onRowClick && "cursor-pointer",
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
    </>
  );
}

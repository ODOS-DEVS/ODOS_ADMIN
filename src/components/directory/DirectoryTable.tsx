import clsx from "clsx";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState, type ReactNode } from "react";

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

/** "Actions", or a blank header, marks the row-actions column. */
const ACTIONS_HEADER = /^(actions?)?$/i;

/** True when the click started on something that already does its own thing. */
/**
 * Whether the table fits its card. When it does, the wrapper stays
 * `overflow: visible` so the header can stick under the topbar; when it
 * doesn't (long product names, a narrow laptop), the wrapper scrolls sideways
 * inside the card instead of pushing the whole page under the sidebar.
 */
function useTableFits() {
  const wrapper = useRef<HTMLDivElement>(null);
  // Starts false: until measured, scroll inside the card. A wrong "fits" lets
  // the table widen the page; a wrong "doesn't fit" only loses the sticky header.
  const [fits, setFits] = useState(false);

  useEffect(() => {
    const node = wrapper.current;
    const table = node?.querySelector("table");
    if (!node || !table) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      // After layout settles (fonts, images, late cells), not mid-commit.
      frame = requestAnimationFrame(() => setFits(table.scrollWidth <= node.clientWidth + 1));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(table);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  });

  return { wrapper, fits };
}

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
  const { wrapper, fits } = useTableFits();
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
    <ul className="stacked-rows divide-y divide-lineSoft bg-surface sm:hidden">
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
                className="mt-1 size-4 shrink-0 cursor-pointer rounded-[4px] border-lineStrong accent-accent"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              {/* Wraps: an icon menu sits beside the title; a group of text buttons
                that would not fit drops onto its own line instead of widening the row. */}
              <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-2">
                <div className="min-w-0 flex-1 basis-[12rem] text-[13.5px] text-ink">{primaryColumn?.render(row)}</div>
                {actionsColumn ? <div className="-mr-2 -mt-1 min-w-0 max-w-full shrink-0">{actionsColumn.render(row)}</div> : null}
              </div>
              {restColumns.length > 0 ? (
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                  {restColumns.map((column) => (
                    <div key={column.key} className="min-w-0">
                      <dt className="truncate text-xs text-textMuted">{column.header}</dt>
                      <dd className="mt-0.5 min-w-0 text-ink [&_*]:text-left [&]:text-left">{column.render(row)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>

    {/* Tablet and up: the table. When it fits, the header sticks under the
        topbar while the page scrolls; when it doesn't, it scrolls sideways
        inside the card (a scroll box can't host a page-sticky header). */}
    <div ref={wrapper} className={clsx("relative hidden overflow-x-auto sm:block", fits && "xl:overflow-x-visible")}>
      <table className="min-w-full text-[13.5px]">
        <thead className={clsx("bg-surface shadow-[inset_0_-1px_0_theme(colors.line)]", fits && "xl:sticky xl:top-14 xl:z-[2]")}>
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
                  className="size-4 cursor-pointer rounded-[4px] border-lineStrong accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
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
                    <span className="sr-only">{column.header || "Actions"}</span>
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
                      className="size-4 cursor-pointer rounded-[4px] border-lineStrong accent-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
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

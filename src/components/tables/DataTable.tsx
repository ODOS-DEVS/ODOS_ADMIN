import clsx from "clsx";
import type React from "react";
import type { ReactNode } from "react";

type Column<T> = {
  key: string;
  header: string;
  className?: string;
  render: (row: T) => ReactNode;
};

type DataTableProps<T> = {
  columns: Array<Column<T>>;
  data: T[];
  keyExtractor: (row: T) => string;
  rowClassName?: string;
  compact?: boolean;
  onRowClick?: (row: T) => void;
};

const ACTIONS_HEADER = /^actions?$/i;

function fromInteractive(event: React.MouseEvent) {
  return Boolean((event.target as HTMLElement).closest("a,button,input,select,textarea,label,[role='menu']"));
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  rowClassName,
  compact = false,
  onRowClick,
}: DataTableProps<T>) {
  const actionsColumn = columns.find((column) => ACTIONS_HEADER.test(column.header.trim()));
  const [primaryColumn, ...restColumns] = columns.filter((column) => column !== actionsColumn);

  return (
    <>
    {/* Phones: stacked, labelled rows instead of a table you have to scroll. */}
    <ul className="divide-y divide-lineSoft bg-surface sm:hidden">
      {data.map((row) => (
        <li
          key={keyExtractor(row)}
          onClick={onRowClick ? (event) => { if (!fromInteractive(event)) onRowClick(row); } : undefined}
          className={clsx("px-4 py-3", onRowClick && "cursor-pointer active:bg-surfaceMuted")}
        >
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
        </li>
      ))}
    </ul>
    <div className="hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[34rem] text-[13.5px]">
        <thead className="border-b border-line bg-surface">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={clsx(
                  "h-9 whitespace-nowrap px-4 py-2 text-left text-[12.5px] font-medium text-textMuted",
                    "[&]:text-[12.5px] [&]:font-medium [&]:text-textMuted",
                  column.className,
                )}
              >
                {ACTIONS_HEADER.test(column.header.trim()) ? (
                  <span className="sr-only">{column.header}</span>
                ) : (
                  column.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-lineSoft bg-surface">
          {data.map((row) => (
            <tr
              key={keyExtractor(row)}
              onClick={onRowClick ? (event) => { if (!fromInteractive(event)) onRowClick(row); } : undefined}
              className={clsx("transition-colors hover:bg-surfaceMuted", onRowClick && "cursor-pointer", rowClassName)}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={clsx(
                    "align-middle text-ink",
                    compact ? "px-4 py-2.5" : "px-4 py-3",
                    column.className,
                  )}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

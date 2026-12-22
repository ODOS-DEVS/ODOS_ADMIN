import clsx from "clsx";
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
};

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  rowClassName,
  compact = false,
}: DataTableProps<T>) {
  return (
    <div className="overflow-x-auto">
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
                {/^actions?$/i.test(column.header.trim()) ? (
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
              className={clsx("transition-colors hover:bg-surfaceMuted", rowClassName)}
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
  );
}

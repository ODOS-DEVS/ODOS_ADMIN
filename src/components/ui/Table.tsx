import clsx from "clsx";
import { useNavigate } from "react-router-dom";
import type { ReactNode } from "react";

export type Column<Row> = {
  /** Stable key; also the default header text source. */
  id: string;
  header: ReactNode;
  /** Fixed px width from the frames. Omit to let the column take the slack. */
  width?: number;
  align?: "left" | "right";
  /** Numbers get the mono face and tabular figures. */
  mono?: boolean;
  render: (row: Row) => ReactNode;
};

type TableProps<Row> = {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  /** Makes the whole row a link. The frames have no per-row button cluster. */
  rowHref?: (row: Row) => string;
  /** Rendered instead of the body when there are no rows. */
  empty?: ReactNode;
  /** "Showing 1–15 of 47" plus Previous / Next. */
  footer?: ReactNode;
  className?: string;
};

/**
 * One table for the whole console: 37px header, 39px rows, hairline dividers,
 * the whole row a link.
 *
 * Rows used to end in a cluster of three icon buttons — view, open, edit — all
 * of which went to the same page. The row itself is the link now, so the
 * pointer target is the full width of the screen instead of a 24px icon, and
 * the column that held them is free for data.
 *
 * Numeric columns are right-aligned and tabular so a column of money can be
 * compared by eye down the page rather than read value by value.
 */
export function Table<Row>({
  columns,
  rows,
  rowKey,
  rowHref,
  empty,
  footer,
  className,
}: TableProps<Row>) {
  const navigate = useNavigate();

  return (
    <div className={clsx("overflow-hidden rounded-card border border-line bg-surface", className)}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-body">
          <thead>
            <tr className="h-[37px] border-b border-line bg-surfaceMuted">
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  style={column.width ? { width: column.width } : undefined}
                  className={clsx(
                    "px-4 text-label font-medium text-textMuted",
                    column.align === "right" ? "text-right" : "text-left",
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-0">
                  {empty}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const href = rowHref?.(row);
                return (
                  <tr
                    key={rowKey(row)}
                    onClick={href ? () => navigate(href) : undefined}
                    // A row that navigates has to be reachable and operable
                    // from the keyboard too, so it carries the link role and
                    // answers to Enter rather than being a mouse-only target.
                    role={href ? "link" : undefined}
                    tabIndex={href ? 0 : undefined}
                    onKeyDown={
                      href
                        ? (event) => {
                            if (event.key === "Enter") navigate(href);
                          }
                        : undefined
                    }
                    className={clsx(
                      "h-[39px] border-b border-lineSoft last:border-b-0",
                      href &&
                        "cursor-pointer transition hover:bg-surfaceMuted focus-visible:bg-surfaceMuted focus-visible:outline-none",
                    )}
                  >
                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={clsx(
                          "px-4 text-ink2",
                          column.align === "right" ? "text-right" : "text-left",
                          column.mono && "font-mono tabular-nums",
                        )}
                      >
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {footer ? (
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-body text-textMuted">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

type TableFooterProps = {
  page: number;
  pageSize: number;
  total: number;
  onPrevious: () => void;
  onNext: () => void;
};

/** "Showing 1–15 of 47" with Previous / Next, as the frames draw it. */
export function TableFooter({ page, pageSize, total, onPrevious, onNext }: TableFooterProps) {
  const first = total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);
  const canPrevious = page > 0;
  const canNext = last < total;

  return (
    <>
      <span className="tabular-nums">
        Showing {first}–{last} of {total}
      </span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          onClick={onPrevious}
          disabled={!canPrevious}
          className="rounded-control px-2 py-1 transition hover:bg-surfaceMuted hover:text-textStrong disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Previous
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          className="rounded-control px-2 py-1 transition hover:bg-surfaceMuted hover:text-textStrong disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
        >
          Next
        </button>
      </span>
    </>
  );
}

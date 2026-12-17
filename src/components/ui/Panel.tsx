import clsx from "clsx";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";

type PanelProps = {
  title?: ReactNode;
  /** Small muted text beside the title — "0 open", "Owed GH₵18.00 · held GH₵0.00". */
  meta?: ReactNode;
  /** One link on the right of the header: "Finance →", "All orders →". */
  link?: { label: string; to: string };
  /** Anything else in the header's right slot. Ignored when `link` is set. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
};

/**
 * The container everything on a page sits in: 1px border, 8px radius, a 42px
 * header with a hairline under it.
 *
 * Measured from the frames. No elevation — containers are separated from the
 * canvas by a border and the canvas being slightly darker than them, which is
 * what makes a dense page of them stay calm.
 *
 * `min-w-0` because a Panel is almost always a grid or flex child, and those
 * default to `min-width: auto` — so a wide table inside would push the column
 * past the viewport instead of scrolling within its own overflow container.
 */
export function Panel({
  title,
  meta,
  link,
  action,
  children,
  className,
  bodyClassName,
}: PanelProps) {
  const hasHeader = Boolean(title || meta || link || action);

  return (
    <section
      className={clsx("min-w-0 rounded-card border border-line bg-surface", className)}
    >
      {hasHeader ? (
        <div className="flex h-[42px] items-center gap-3 border-b border-line px-4">
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            {title ? (
              <h2 className="truncate text-section font-semibold text-textStrong">{title}</h2>
            ) : null}
            {meta ? <p className="truncate text-body text-textMuted">{meta}</p> : null}
          </div>
          {link ? (
            <Link
              to={link.to}
              className="shrink-0 text-body text-textMuted transition hover:text-textStrong"
            >
              {link.label} <span aria-hidden>→</span>
            </Link>
          ) : (
            action
          )}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

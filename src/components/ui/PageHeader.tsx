import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  /**
   * One line saying what this page is holding right now — "79 things are
   * waiting on an admin", "47 placed this month · GH₵900 collected".
   *
   * The frames use this slot for a live summary, not a description of the
   * feature. A sentence that would read the same on an empty database is
   * taking up the place of one that tells you whether to care.
   */
  description?: ReactNode;
  actions?: ReactNode;
};

/** H1 + live summary on the left, at most one primary action on the right. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-h1 font-semibold text-textStrong">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-3xl text-body text-textMuted">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-2">{actions}</div>
      ) : null}
    </div>
  );
}

import clsx from "clsx";

export type View = {
  id: string;
  label: string;
  /**
   * Server total for this view, not the length of the page you are looking at.
   * A tab that says 15 and lists 15 of 47 is lying about the smaller number,
   * which is the one people act on.
   */
  count?: number;
};

type ViewsProps = {
  views: View[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
};

/**
 * The row of named views above a table: "All 15 · Needs action 2 · Unpaid 1".
 *
 * Plain text with the count set small and raised beside it, the active one in
 * ink — no pills, no underline bar, no boxes. The frames treat these as a
 * sentence you read across, and anything heavier turns five words into five
 * buttons competing with the page's actual action.
 */
export function Views({ views, activeId, onChange, className }: ViewsProps) {
  return (
    <div
      role="tablist"
      className={clsx("flex flex-wrap items-center gap-x-5 gap-y-2", className)}
    >
      {views.map((view) => {
        const isActive = view.id === activeId;
        return (
          <button
            key={view.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(view.id)}
            className={clsx(
              "group flex items-baseline gap-1 text-body transition",
              isActive
                ? "font-medium text-textStrong"
                : "text-textMuted hover:text-textStrong",
            )}
          >
            <span>{view.label}</span>
            {view.count === undefined ? null : (
              <span
                className={clsx(
                  "text-micro tabular-nums",
                  isActive ? "text-textMuted" : "text-textSubtle",
                )}
              >
                {view.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

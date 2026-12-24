import clsx from "clsx";

import { useTabStrip } from "@/hooks/useTabStrip";

export type SegmentedTab<T extends string> = {
  value: T;
  label: string;
  /** Optional running count. Omit rather than passing 0 when the count is unknown. */
  count?: number;
};

type SegmentedTabsProps<T extends string> = {
  tabs: Array<SegmentedTab<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
};

/**
 * The status switcher that sits opposite the search field.
 *
 * These are the states an operator triages by, so they get one tap rather than
 * hiding inside the filter dropdowns next to them — the dropdowns are for
 * narrowing, this is for switching what you are looking at.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
}: SegmentedTabsProps<T>) {
  const strip = useTabStrip(value, tabs.map((tab) => tab.value), onChange);
  return (
    <div
      ref={strip.ref}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={strip.onKeyDown}
      className="relative no-scrollbar flex min-w-0 max-w-full gap-5 overflow-x-auto shadow-[inset_0_-1px_0_theme(colors.lineSoft)]"
    >
      {tabs.map((tab) => {
        const isActive = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.value)}
            className={clsx(
              "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[13.5px] font-medium transition-colors max-sm:h-11",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30",
              isActive
                ? "border-ink text-ink"
                : "border-transparent text-textMuted hover:text-ink",
            )}
          >
            {tab.label}
            {typeof tab.count === "number" ? (
              <span
                className={clsx(
                  "text-[12.5px] font-normal tabular-nums",
                  isActive ? "text-ink" : "text-textMuted",
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

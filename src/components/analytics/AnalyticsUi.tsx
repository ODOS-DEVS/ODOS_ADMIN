import clsx from "clsx";

import { SkeletonBlock, SkeletonGrid } from "@/components/ui/Skeleton";

type MetricBarProps = {
  label: string;
  value: number;
  max: number;
  displayValue: string;
  tone?: "sky" | "amber" | "emerald" | "accent" | "fuchsia" | "neutral";
  animationDelay?: number;
};

/** Tone keys map onto the app's semantic status tokens — no raw Tailwind palette colors. */
const toneClasses = {
  sky: "bg-info",
  amber: "bg-warning",
  emerald: "bg-success",
  accent: "bg-series-1", // chart data, blue first
  fuchsia: "bg-danger",
  neutral: "bg-neutral",
};

export function MetricBar({
  label,
  value,
  max,
  displayValue,
  tone = "accent",
  animationDelay = 0,
}: MetricBarProps) {
  const width = max > 0 ? Math.max((value / max) * 100, value > 0 ? 6 : 0) : 0;

  return (
    <div
      className=""
    >
      <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
        <span className="text-ink2 first-letter:uppercase">{label}</span>
        <span className="shrink-0 tabular-nums text-ink">{displayValue}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-lineSoft">
        <div
          className={clsx("h-full rounded-full", toneClasses[tone])}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export function MetricRow({
  label,
  value,
  hint,
  tone = "default",
  animationDelay = 0,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "success" | "warning" | "info";
  animationDelay?: number;
}) {
  const toneBorder = {
    default: "",
    success: "",
    warning: "",
    info: "",
  };

  return (
    <div
      className={clsx(
        " rounded-card border px-3 py-2.5",
        toneBorder[tone],
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] text-ink2">{label}</p>
        <p className="text-[13.5px] font-medium tabular-nums text-ink">{value}</p>
      </div>
      {hint ? <p className="mt-0.5 text-[12.5px] leading-4 text-textMuted">{hint}</p> : null}
    </div>
  );
}

export function InsightPill({
  label,
  value,
  hint,
  animationDelay = 0,
}: {
  label: string;
  value: string;
  hint?: string;
  animationDelay?: number;
}) {
  return (
    <div
      className="py-1"
      title={hint}
    >
      <p className="text-[13px] text-textMuted">{label}</p>
      <p className="figure mt-0.5 text-lg font-semibold text-ink">{value}</p>
      {hint ? <p className="mt-0.5 text-[12.5px] text-textMuted">{hint}</p> : null}
    </div>
  );
}

export function DistributionList({
  items,
  emptyLabel,
  tone = "accent",
}: {
  items: Array<{ key: string; label: string; count: number }>;
  emptyLabel: string;
  tone?: MetricBarProps["tone"];
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-card border border-line bg-surface px-3 py-5 text-center text-xs text-textMuted">
        {emptyLabel}
      </p>
    );
  }

  const max = Math.max(...items.map((item) => item.count), 1);

  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <MetricBar
          key={item.key}
          label={item.label}
          value={item.count}
          max={max}
          displayValue={String(item.count)}
          tone={tone}
          animationDelay={80 + index * 40}
        />
      ))}
    </div>
  );
}

export function AnalyticsSkeleton() {
  return (
    <div className="space-y-5">
      <SkeletonBlock className="h-48 rounded-card" />
      <SkeletonGrid count={4} className="grid grid-cols-2 gap-3 lg:grid-cols-4" tileClassName="h-28 rounded-card" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <SkeletonBlock className="h-72 rounded-card xl:col-span-8" />
        <SkeletonBlock className="h-72 rounded-card xl:col-span-4" />
      </div>
      <SkeletonBlock className="h-64 rounded-card" />
    </div>
  );
}

export function FullAnalyticsSkeleton() {
  return (
    <div className="space-y-4">
      <SkeletonBlock className="h-20 rounded-card" />
      <SkeletonBlock className="h-10 rounded-card" />
      {Array.from({ length: 8 }).map((_, index) => (
        <SkeletonBlock key={`full-analytics-section-${index}`} className="h-48 rounded-card" />
      ))}
    </div>
  );
}

export function StatGrid({
  items,
  columns = 4,
}: {
  items: Array<{ label: string; value: string; hint?: string }>;
  columns?: 2 | 3 | 4;
}) {
  const columnClass =
    columns === 2
      ? "md:grid-cols-2"
      : columns === 3
        ? "md:grid-cols-2 xl:grid-cols-3"
        : "md:grid-cols-2 xl:grid-cols-4";

  return (
    <div className={clsx("grid grid-cols-2 gap-2", columnClass)}>
      {items.map((item) => (
        <InsightPill key={item.label} label={item.label} value={item.value} hint={item.hint} />
      ))}
    </div>
  );
}

export function ReportSectionNav({
  groups,
  activeId,
  onSelect,
}: {
  groups: Array<{ label: string; sections: Array<{ id: string; label: string }> }>;
  activeId?: string;
  onSelect: (id: string) => void;
}) {
  // Underline tabs, as everywhere else: the active section is ink with an ink
  // rule, never an orange pill (orange is reserved for "act here").
  return (
    <nav aria-label="Report sections" className="sticky top-14 z-20 rounded-card border border-line bg-surface">
      <div className="relative no-scrollbar overflow-x-auto px-4">
        <div className="flex min-w-max items-center gap-5" role="tablist">
          {groups.map((group, groupIndex) => (
            <div key={group.label} className="flex items-center gap-5" role="presentation">
              {groupIndex > 0 ? <span className="h-5 w-px shrink-0 bg-line" aria-hidden /> : null}
              <span className="shrink-0 text-[12.5px] text-textMuted" aria-hidden>
                {group.label}
              </span>
              {group.sections.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={activeId === section.id}
                  onClick={() => onSelect(section.id)}
                  className={clsx(
                    "-mb-px h-11 shrink-0 border-b-2 text-[13.5px] font-medium transition-colors",
                    activeId === section.id
                      ? "border-ink text-ink"
                      : "border-transparent text-textMuted hover:text-ink",
                  )}
                >
                  {section.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </nav>
  );
}

import clsx from "clsx";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";

import { FigureValue } from "@/components/ui/FigureValue";
import { formatGrowth } from "@/utils/formatGrowth";

type Delta = {
  /** Percentage change. Negative renders as a decline. */
  percent: number;
  /** What the change is measured against, e.g. "vs last month". Never invent this. */
  label: string;
};

type MetricStatProps = {
  label: string;
  value: string;
  /** Kept for callers; not rendered. */
  icon: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger" | "info";
  delta?: Delta;
  /** Shown under the value when there is no delta to report. */
  caption?: string;
  /** Kept for callers; entrance motion is gone. */
  animationDelay?: number;
};

/**
 * A single figure in a KPI strip. A delta is only rendered when the caller has
 * a real comparison to pass — a fabricated trend is worse than none.
 */
export function MetricStat({ label, value, delta, caption }: MetricStatProps) {
  const isDown = delta ? delta.percent < 0 : false;
  const isFlat = delta ? delta.percent === 0 : false;
  const DeltaIcon = isDown ? ArrowDownRight : ArrowUpRight;

  return (
    <div className="min-w-0 bg-surface px-4 py-3.5">
      <p className="text-[13px] font-medium leading-[18px] text-textMuted">{label}</p>

      <p className="figure mt-1.5 text-[26px] font-semibold leading-[30px] text-ink [overflow-wrap:anywhere] max-sm:text-[21px] max-sm:leading-[26px]">
        <FigureValue value={value} />
      </p>

      {delta ? (
        isFlat ? (
          <p className="mt-1 text-[12.5px] text-textMuted">No change {delta.label}</p>
        ) : (
          <p
            className={clsx(
              "mt-1 inline-flex items-center gap-0.5 text-[12.5px] tabular-nums",
              isDown ? "text-danger-text" : "text-success-text",
            )}
          >
            <DeltaIcon className="size-3" aria-hidden />
            {formatGrowth(delta.percent)} {delta.label}
          </p>
        )
      ) : caption ? (
        <p className="mt-1 text-[12.5px] text-textMuted">{caption}</p>
      ) : null}
    </div>
  );
}

import clsx from "clsx";
import type { LucideIcon } from "lucide-react";

import { FigureValue } from "@/components/ui/FigureValue";

type StatCardProps = {
  label: string;
  value: string;
  hint?: string;
  /** Kept for callers; not rendered. */
  icon: LucideIcon;
  variant?: "hero" | "compact";
  tone?: "default" | "warning" | "success" | "info";
  /** Kept for callers; entrance motion is gone. */
  animationDelay?: number;
  onClick?: () => void;
};

/**
 * One cell of a KPI strip. Place cells inside a `KPI_STRIP_CLASS` wrapper so
 * they read as one container split by hairlines.
 */
export function StatCard({ label, value, hint, variant = "hero", onClick }: StatCardProps) {
  const interactive = Boolean(onClick);
  const Wrapper = interactive ? "button" : "div";

  if (variant === "compact") {
    return (
      <Wrapper
        type={interactive ? "button" : undefined}
        onClick={onClick}
        className={clsx(
          "inline-flex items-baseline gap-1.5 text-left text-[13.5px] text-ink2",
          interactive && "underline-offset-4 transition-colors hover:text-accent hover:underline",
        )}
      >
        <span className="font-semibold text-ink">{value}</span>
        <span>{label.toLowerCase()}</span>
      </Wrapper>
    );
  }

  return (
    <Wrapper
      type={interactive ? "button" : undefined}
      onClick={onClick}
      className={clsx(
        "min-w-0 bg-surface px-4 py-3.5 text-left",
        interactive && "cursor-pointer transition-colors hover:bg-surfaceMuted",
      )}
    >
      <p className="text-[13px] font-medium leading-[18px] text-textMuted">{label}</p>
      <p className="figure mt-1.5 text-[26px] font-semibold leading-[30px] text-ink">
        <FigureValue value={value} />
      </p>
      {hint ? <p className="mt-1 text-[12.5px] text-textMuted">{hint}</p> : null}
    </Wrapper>
  );
}

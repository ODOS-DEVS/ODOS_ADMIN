import clsx from "clsx";

export type StateTone = "success" | "warning" | "danger" | "info" | "neutral" | "accent";

const toneStyles: Record<StateTone, { pill: string; dot: string }> = {
  success: { pill: "text-ink", dot: "bg-success" },
  warning: { pill: "text-ink", dot: "bg-warning" },
  danger: { pill: "text-danger-text", dot: "bg-danger" },
  info: { pill: "text-ink", dot: "bg-info" },
  // "accent" states are work in progress, shown in the in-progress blue so
  // orange stays reserved for "act here".
  accent: { pill: "text-ink", dot: "bg-info" },
  neutral: { pill: "text-textMuted", dot: "bg-neutral" },
};

/**
 * Status as a 7px dot and a word — the same look as StatusBadge.
 *
 * The dot carries the state at a glance when you are scanning a column of forty
 * rows; the word confirms it. Colour alone is never the only signal — the label
 * always spells the state out.
 */
export function StatePill({
  label,
  tone,
  className,
}: {
  label: string;
  tone: StateTone;
  className?: string;
}) {
  const styles = toneStyles[tone];
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-2 whitespace-nowrap text-[13px]",
        styles.pill,
        className,
      )}
    >
      <span className={clsx("size-[7px] shrink-0 rounded-full", styles.dot)} aria-hidden />
      {label}
    </span>
  );
}

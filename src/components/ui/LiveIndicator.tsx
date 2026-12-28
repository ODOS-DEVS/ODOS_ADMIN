import clsx from "clsx";

type LiveIndicatorTone = "success" | "warning" | "danger";

const textClasses: Record<LiveIndicatorTone, string> = {
  success: "text-ink2",
  warning: "text-warning-text",
  danger: "text-danger-text",
};

const dotClasses: Record<LiveIndicatorTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

/** Realtime connection state: a static dot and a word. `pulse` is accepted for compatibility. */
export function LiveIndicator({
  label,
  tone,
}: {
  label: string;
  tone: LiveIndicatorTone;
  pulse?: boolean;
}) {
  const text = label.charAt(0).toUpperCase() + label.slice(1).toLowerCase();
  return (
    <div className={clsx("inline-flex items-center gap-1.5 text-[12.5px]", textClasses[tone])}>
      <span className={clsx("inline-flex size-1.5 rounded-full", dotClasses[tone])} aria-hidden />
      {text}
    </div>
  );
}

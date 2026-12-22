import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { ReactNode } from "react";

type Tone = "danger" | "warning" | "success" | "info";

const toneClasses: Record<Tone, string> = {
  danger: "border-danger/25 bg-danger-soft text-danger-text",
  warning: "border-warning/30 bg-warning-soft text-warning-text",
  success: "border-success/25 bg-success-soft text-success-text",
  // Neutral notes: blue is reserved for "in progress".
  info: "border-line bg-surfaceMuted text-ink2",
};

/** Page notices and form errors: a quiet tinted line with an icon. */
export function InlineAlert({
  tone = "info",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={clsx(
        "flex items-start gap-2.5 rounded-control border px-3.5 py-2.5 text-[13.5px] leading-5",
        toneClasses[tone],
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

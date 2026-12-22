import clsx from "clsx";

type LoadingStateProps = {
  label?: string;
  size?: "md" | "sm";
};

export function LoadingState({ label = "Loading…", size = "md" }: LoadingStateProps) {
  const compact = size === "sm";

  return (
    <div
      role="status"
      className={clsx(
        "flex items-center justify-center gap-2.5 text-[13.5px] text-textMuted",
        compact ? "min-h-24 px-4 py-6" : "min-h-40",
      )}
    >
      <span className="size-4 animate-spin rounded-full border-2 border-lineStrong border-t-ink2" aria-hidden />
      {label}
    </div>
  );
}

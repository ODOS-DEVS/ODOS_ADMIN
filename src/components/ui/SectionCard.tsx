import clsx from "clsx";
import type { ReactNode } from "react";

type SectionCardProps = {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  compact?: boolean;
  className?: string;
  bodyClassName?: string;
  animationDelay?: number;
};

export function SectionCard({
  title,
  description,
  action,
  children,
  compact = false,
  className,
  bodyClassName,
  animationDelay = 0,
}: SectionCardProps) {
  return (
    <section
      data-delay={animationDelay || undefined}
      className={clsx(
        // min-w-0 because a SectionCard is almost always a grid or flex child,
        // and those default to min-width:auto — so a wide table inside would
        // push the whole column past the viewport instead of scrolling within
        // its own overflow-x-auto. This is the single most common cause of
        // horizontal page scroll on a phone.
        "min-w-0 rounded-card border border-line bg-surface",
        className,
      )}
    >
      {title || description || action ? (
        <div
          className={clsx(
            "flex flex-col gap-2 border-b border-lineSoft px-4 py-3 sm:flex-row sm:items-center sm:justify-between",
          )}
        >
          <div className="min-w-0">
            {title ? (
              <h2 className="font-display text-base font-semibold leading-6 text-ink">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-[13px] text-textMuted">
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
        </div>
      ) : null}
      <div className={clsx("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

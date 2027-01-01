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
            // Wraps rather than stacks: a short action ("View all") stays beside the
            // title on a phone, a long one drops underneath.
            "flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-lineSoft px-4 py-3 sm:items-center",
          )}
        >
          <div className="min-w-0 flex-1 basis-[12rem]">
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
      {/* A caller's own `p-*` replaces the default padding (Tailwind orders p-0
          before p-4, so passing both would silently keep p-4). */}
      <div className={clsx(!/(^|\s)p-/.test(bodyClassName ?? "") && "p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

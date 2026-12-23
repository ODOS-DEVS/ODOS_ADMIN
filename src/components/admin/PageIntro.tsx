import type { ReactNode } from "react";

/** Plain page title block — no gradients or duplicate stat strips. */
export function AdminPageIntro({
  eyebrow,
  title,
  description,
  meta,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  meta?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between" data-section={eyebrow}>
      <div className="min-w-0">
        <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-[70ch] text-sm leading-relaxed text-textMuted">{description}</p>
        ) : null}
        {meta ? <p className="mt-1 text-[12.5px] text-textMuted">{meta}</p> : null}
      </div>
      {actions ? <div className="admin-header-actions shrink-0">{actions}</div> : null}
    </div>
  );
}

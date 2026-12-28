import type { ReactNode } from "react";

type PageHeaderProps = {
  /** Kept for callers; not rendered — the breadcrumb already says where you are. */
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
};

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">
          {title}
        </h1>
        <p className="mt-1 max-w-[70ch] text-sm text-textMuted">{description}</p>
      </div>
      {actions ? <div className="admin-header-actions">{actions}</div> : null}
    </div>
  );
}

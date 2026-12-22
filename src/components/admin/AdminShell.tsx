import clsx from "clsx";
import { ArrowLeft, PanelsTopLeft, RefreshCw } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { InsightPill } from "@/components/analytics/AnalyticsUi";
import { Button } from "@/components/ui/Button";
import { DetailField } from "@/components/ui/DetailList";
import { SectionCard } from "@/components/ui/SectionCard";
import { SkeletonBlock, SkeletonGrid } from "@/components/ui/Skeleton";

export const HEADER_ACTION_BUTTON_CLASS = "whitespace-nowrap";

/** H1 + description. The eyebrow prop is accepted by the headers but not rendered. */
function PageTitle({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="min-w-0">
      <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">
        {title}
      </h1>
      {description ? <div className="mt-1 max-w-[70ch] text-sm text-textMuted">{description}</div> : null}
    </div>
  );
}

const HEADER_ROW_CLASS = "flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between";

export function AdminHeaderActions({ children }: { children: ReactNode }) {
  return <div className="admin-header-actions">{children}</div>;
}

/** @deprecated Use AdminHeaderActions */
export const DetailHeaderActions = AdminHeaderActions;

export function HeaderActionButton({
  children,
  className,
  ...rest
}: ComponentProps<typeof Button>) {
  return (
    <Button className={clsx(HEADER_ACTION_BUTTON_CLASS, className)} {...rest}>
      {children}
    </Button>
  );
}

/** @deprecated Use HeaderActionButton */
export const DetailHeaderActionButton = HeaderActionButton;

export function AdminBriefHeader({
  eyebrow,
  title,
  description,
  fullRoute,
  fullLabel = "Open full view",
  onRefresh,
  refreshing = false,
}: {
  eyebrow: string;
  title: string;
  description: string;
  fullRoute: string;
  fullLabel?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const navigate = useNavigate();
  return (
    <div className={HEADER_ROW_CLASS} data-section={eyebrow}>
      <PageTitle title={title} description={description} />
      <AdminHeaderActions>
        {onRefresh ? (
          <HeaderActionButton
            variant="secondary"
            leftIcon={<RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />}
            onClick={onRefresh}
            disabled={refreshing}
          >
            Refresh
          </HeaderActionButton>
        ) : null}
        <HeaderActionButton leftIcon={<PanelsTopLeft className="size-4" />} onClick={() => navigate(fullRoute)}>
          {fullLabel}
        </HeaderActionButton>
      </AdminHeaderActions>
    </div>
  );
}

export function AdminFullHeader({
  eyebrow,
  title,
  description,
  backRoute,
  backLabel = "Brief overview",
  onRefresh,
  refreshing = false,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  backRoute: string;
  backLabel?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  actions?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className={HEADER_ROW_CLASS} data-section={eyebrow}>
      <PageTitle title={title} description={description} />
      <AdminHeaderActions>
        <HeaderActionButton
          variant="ghost"
          leftIcon={<ArrowLeft className="size-4" />}
          onClick={() => navigate(backRoute)}
        >
          {backLabel}
        </HeaderActionButton>
        {onRefresh ? (
          <HeaderActionButton
            variant="secondary"
            leftIcon={<RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />}
            onClick={onRefresh}
            disabled={refreshing}
          >
            Refresh
          </HeaderActionButton>
        ) : null}
        {actions}
      </AdminHeaderActions>
    </div>
  );
}

export function AdminDetailHeader({
  eyebrow,
  title,
  description,
  backRoute,
  backLabel = "Directory",
  onRefresh,
  refreshing = false,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  backRoute: string;
  backLabel?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  actions?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className={HEADER_ROW_CLASS} data-section={eyebrow}>
      <PageTitle title={title} description={description} />
      <AdminHeaderActions>
        <HeaderActionButton
          variant="ghost"
          leftIcon={<ArrowLeft className="size-4" />}
          onClick={() => navigate(backRoute)}
          title="Back to directory"
        >
          {backLabel}
        </HeaderActionButton>
        {onRefresh ? (
          <HeaderActionButton
            variant="secondary"
            leftIcon={<RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />}
            onClick={onRefresh}
            disabled={refreshing}
          >
            Refresh
          </HeaderActionButton>
        ) : null}
        {actions}
      </AdminHeaderActions>
    </div>
  );
}

export function AdminTabNav({
  sections,
  activeId,
  onSelect,
}: {
  sections: Array<{ id: string; label: string }>;
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="no-scrollbar overflow-x-auto shadow-[inset_0_-1px_0_#dddbd5]">
      <div className="flex min-w-max gap-5" role="tablist">
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={activeId === section.id}
            onClick={() => onSelect(section.id)}
            className={clsx(
              "h-10 border-b-2 text-[13.5px] font-medium transition-colors max-sm:h-11",
              activeId === section.id
                ? "border-ink text-ink"
                : "border-transparent text-textMuted hover:text-ink",
            )}
          >
            {section.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function AdminTabPanel({
  activeSection,
  sectionId,
  children,
}: {
  activeSection: string;
  sectionId: string;
  children: ReactNode;
}) {
  if (activeSection !== sectionId) return null;
  return (
    <div key={sectionId}>
      {children}
    </div>
  );
}

export function AdminKpiGrid({
  items,
  columns = 4,
}: {
  items: Array<{ label: string; value: string; hint?: string }>;
  columns?: 2 | 3 | 4;
}) {
  const columnClass =
    columns === 2 ? "md:grid-cols-2" : columns === 3 ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2 xl:grid-cols-4";
  return (
    <div className={clsx("grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line", columnClass)}>
      {items.map((item) => (
        <div key={item.label} className="bg-surface px-4 py-3">
          <InsightPill label={item.label} value={item.value} hint={item.hint} />
        </div>
      ))}
    </div>
  );
}

export function AdminCallout({
  title,
  description,
  fullRoute,
  ctaLabel,
  meta,
}: {
  title: string;
  description: string;
  fullRoute: string;
  ctaLabel: string;
  meta?: string;
}) {
  const navigate = useNavigate();
  return (
    <SectionCard compact title={title} description={description}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {meta ? <p className="text-sm text-textMuted">{meta}</p> : <span />}
        <Button variant="secondary" onClick={() => navigate(fullRoute)}>
          {ctaLabel}
        </Button>
      </div>
    </SectionCard>
  );
}

export function AdminPageSkeleton({ blocks = 3 }: { blocks?: number }) {
  return (
    <div className="space-y-4">
      <SkeletonBlock className="h-14 rounded-card" />
      <SkeletonGrid count={4} className="grid grid-cols-2 gap-px overflow-hidden rounded-card xl:grid-cols-4" tileClassName="h-24 rounded-none" variant="muted" />
      {Array.from({ length: blocks }).map((_, index) => (
        <SkeletonBlock key={`sk-block-${index}`} className="h-40 rounded-card" />
      ))}
    </div>
  );
}

export function AdminDetailTile({ label, value }: { label: string; value: ReactNode }) {
  return <DetailField label={label} value={value} />;
}


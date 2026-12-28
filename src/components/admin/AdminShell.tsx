import clsx from "clsx";
import { resolvePageTitle } from "@/utils/pageTitles";
import { ArrowLeft, PanelsTopLeft, RefreshCw } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { InsightPill } from "@/components/analytics/AnalyticsUi";
import { Button } from "@/components/ui/Button";
import { DetailField } from "@/components/ui/DetailList";
import { SectionCard } from "@/components/ui/SectionCard";
import { SkeletonBlock, SkeletonGrid } from "@/components/ui/Skeleton";
import { useTabStrip } from "@/hooks/useTabStrip";

export const HEADER_ACTION_BUTTON_CLASS = "whitespace-nowrap";

/** H1 + description. The eyebrow prop is accepted by the headers but not rendered. */
function PageTitle({
  title,
  description,
  back,
}: {
  title: string;
  description?: ReactNode;
  /** Phones only: a labelled back link above the title (the header's icon button is hidden there). */
  back?: { label: string; onClick: () => void };
}) {
  return (
    <div className="min-w-0">
      {back ? (
        <button
          type="button"
          onClick={back.onClick}
          className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-sm font-medium text-ink2 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 sm:hidden"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {back.label}
        </button>
      ) : null}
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
            <span className="max-sm:sr-only">Refresh</span>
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
      <PageTitle title={title} description={description} back={{ label: backLabel, onClick: () => navigate(backRoute) }} />
      <AdminHeaderActions>
        <HeaderActionButton
          variant="ghost"
          leftIcon={<ArrowLeft className="size-4" />}
          onClick={() => navigate(backRoute)}
          className="max-sm:hidden"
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
            <span className="max-sm:sr-only">Refresh</span>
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
  backLabel,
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
  // The back link names the parent list ("Orders"), not a generic "Directory".
  const parentLabel = backLabel ?? resolvePageTitle(backRoute);
  return (
    <div className={HEADER_ROW_CLASS} data-section={eyebrow}>
      <PageTitle
        title={title}
        description={description}
        back={{ label: parentLabel, onClick: () => navigate(backRoute) }}
      />
      <AdminHeaderActions>
        <HeaderActionButton
          variant="ghost"
          leftIcon={<ArrowLeft className="size-4" />}
          onClick={() => navigate(backRoute)}
          title={`Back to ${parentLabel.toLowerCase()}`}
          className="max-sm:hidden"
        >
          {parentLabel}
        </HeaderActionButton>
        {onRefresh ? (
          <HeaderActionButton
            variant="secondary"
            leftIcon={<RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />}
            onClick={onRefresh}
            disabled={refreshing}
          >
            <span className="max-sm:sr-only">Refresh</span>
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
  const strip = useTabStrip(activeId, sections.map((section) => section.id), onSelect);
  return (
    <div ref={strip.ref} className="relative no-scrollbar overflow-x-auto shadow-[inset_0_-1px_0_theme(colors.line)]">
      <div className="flex min-w-max gap-5" role="tablist" onKeyDown={strip.onKeyDown}>
        {sections.map((section) => (
          <button
            key={section.id}
            type="button"
            role="tab"
            aria-selected={activeId === section.id}
            tabIndex={activeId === section.id ? 0 : -1}
            onClick={() => onSelect(section.id)}
            className={clsx(
              "h-10 border-b-2 text-[13.5px] font-medium transition-colors max-sm:h-11",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30",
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
  // Wider minimum cells when the caller asked for fewer columns.
  const basisClass = columns === 2 ? "[&>*]:basis-[16rem]" : columns === 3 ? "[&>*]:basis-[13rem]" : "";
  return (
    <div className={clsx("kpi-strip", basisClass)}>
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


/**
 * Sits at the top of a detail overview when the record is waiting on a
 * decision, so the operator does not have to hunt for it in another tab.
 * Callers pass the same buttons/handlers their actions tab already uses.
 */
export function DecisionBar({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-ink">{title}</p>
        {description ? <p className="mt-0.5 text-[13px] text-textMuted">{description}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

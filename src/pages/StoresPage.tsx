import { BriefSectionPage } from "@/components/admin/BriefSectionPage";
import { getStores } from "@/api/storesApi";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { ADMIN_BRIEF_SECTIONS } from "@/utils/adminSections";
import { buildStoreSnapshot } from "@/utils/sectionMetrics";
import { countAwaitingVerification, countRestorable } from "@/utils/storeMetrics";
import { MetricBar } from "@/components/analytics/AnalyticsUi";
import { Store, CheckCircle2, PauseCircle, FileEdit, FileText, RotateCcw } from "lucide-react";

/**
 * The stores overview.
 *
 * The two queue counters appear only when there is something in them. A row of
 * permanent zeroes teaches an admin to stop looking at this area, which defeats
 * the reason for surfacing them.
 */
export function StoresPage() {
  return (
    <BriefSectionPage config={ADMIN_BRIEF_SECTIONS.stores} load={getStores}>
      {(stores) => {
        const s = buildStoreSnapshot(stores);
        // Two things with a clock on them. A certificate nobody reads leaves a
        // shop unable to withdraw its earnings, and a closed shop stops being
        // recoverable once its grace period runs out.
        const awaiting = countAwaitingVerification(stores);
        const restorable = countRestorable(stores);
        return (
          <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-px overflow-hidden rounded-card border border-line bg-line">
              <StatCard label="Stores" value={String(s.total)} icon={Store} animationDelay={60} />
              <StatCard label="Active" value={String(s.active)} icon={CheckCircle2} tone="success" animationDelay={110} />
              <StatCard label="Suspended" value={String(s.suspended)} icon={PauseCircle} tone="warning" animationDelay={160} />
              <StatCard label="Draft" value={String(s.draft)} icon={FileEdit} animationDelay={210} />
            </div>
            {awaiting > 0 || restorable > 0 ? (
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line sm:auto-cols-fr sm:grid-flow-col">
                {awaiting > 0 ? (
                  <StatCard
                    label="Certificates awaiting review"
                    value={String(awaiting)}
                    icon={FileText}
                    tone="warning"
                    animationDelay={260}
                  />
                ) : null}
                {restorable > 0 ? (
                  <StatCard
                    label="Closed stores still restorable"
                    value={String(restorable)}
                    icon={RotateCcw}
                    animationDelay={310}
                  />
                ) : null}
              </div>
            ) : null}
            <SectionCard compact title="Store status mix">
              <MetricBar label="Active" value={s.active} max={s.total || 1} displayValue={String(s.active)} tone="emerald" />
              <MetricBar label="Suspended" value={s.suspended} max={s.total || 1} displayValue={String(s.suspended)} tone="amber" />
            </SectionCard>
          </>
        );
      }}
    </BriefSectionPage>
  );
}

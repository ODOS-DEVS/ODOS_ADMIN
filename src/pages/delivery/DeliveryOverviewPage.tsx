import { AlertTriangle, Bike, CheckCircle2, Clock, PackageX, Truck, WalletMinimal } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { getDeliveriesPage } from "@/api/deliveryAdminApi";
import { AssignRiderDialog, type AssignTarget } from "@/components/delivery/AssignRiderDialog";
import { DeliveryStatusPill, Figure } from "@/components/delivery/DeliveryUi";
import { OpenRiderAlerts } from "@/components/delivery/RiderAlerts";
import { MetricStat } from "@/components/directory/MetricStat";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { SectionCard } from "@/components/ui/SectionCard";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePolling } from "@/hooks/usePolling";
import { useToast } from "@/hooks/useToast";
import { useDeliveryOutlet } from "@/pages/delivery/DeliveryLayout";
import type { DeliveryListItem } from "@/types/delivery";
import { formatAgo, formatMinutes, formatRate, minutesSince } from "@/utils/deliveryLabels";

const ATTENTION_LIMIT = 8;
const ATTENTION_POLL_MS = 30_000;

type Attention = {
  waiting: DeliveryListItem[];
  late: DeliveryListItem[];
  problems: DeliveryListItem[];
  /** Totals when the API sends them; otherwise what was loaded. */
  waitingTotal: number;
  problemsTotal: number;
};

function AttentionList({
  title,
  description,
  items,
  emptyText,
  viewAllHref,
  total,
  renderMeta,
  onAssign,
}: {
  title: string;
  description: string;
  items: DeliveryListItem[] | null;
  emptyText: string;
  viewAllHref: string;
  total: number;
  renderMeta: (row: DeliveryListItem) => string;
  onAssign?: (row: DeliveryListItem) => void;
}) {
  return (
    <SectionCard
      title={title}
      description={description}
      bodyClassName="p-0"
      action={
        total > 0 ? (
          <Link
            to={viewAllHref}
            className="inline-flex min-h-9 items-center rounded-control px-2 text-[13.5px] font-medium text-ink2 underline-offset-2 hover:text-ink hover:underline max-sm:min-h-11"
          >
            See all {total}
          </Link>
        ) : null
      }
    >
      {items === null ? (
        <div role="status" aria-label={`Loading ${title.toLowerCase()}`} className="space-y-px">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="h-14 animate-pulse bg-surfaceMuted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13.5px] text-textMuted">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-lineSoft">
          {items.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-[11rem]">
                <Link
                  to={`/delivery/deliveries/${row.id}`}
                  className="font-medium text-ink underline-offset-2 hover:underline"
                >
                  {row.orderNumber}
                </Link>
                <p className="truncate text-[12.5px] text-textMuted">
                  {row.store?.name ?? "Unknown store"}, {renderMeta(row)}
                </p>
                <div className="mt-1">
                  <DeliveryStatusPill status={row.status} isLate={row.isLate} />
                </div>
              </div>
              {onAssign ? (
                <Button variant="secondary" onClick={() => onAssign(row)} className="shrink-0">
                  Assign a rider
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

export function DeliveryOverviewPage() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { can } = useAdminPermissions();
  const canAssign = can("delivery.assign");
  const { overview, overviewError, overviewLoading, refreshOverview, alerts, alertsError, refreshAlerts } =
    useDeliveryOutlet();
  const [attention, setAttention] = useState<Attention | null>(null);
  const [attentionError, setAttentionError] = useState<string | null>(null);
  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);

  const loadAttention = useCallback(async () => {
    if (!token) return;
    try {
      const [waiting, active, problems] = await Promise.all([
        getDeliveriesPage(token, { status: "awaiting" }, { limit: 50, offset: 0 }),
        getDeliveriesPage(token, { status: "active" }, { limit: 100, offset: 0 }),
        getDeliveriesPage(token, { status: "problem" }, { limit: 50, offset: 0 }),
      ]);
      // Longest-waiting first, whatever order the API sent.
      const oldestFirst = (a: DeliveryListItem, b: DeliveryListItem) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      setAttention({
        waiting: [...waiting.items].sort(oldestFirst),
        // Same rule as the overview's "late right now": a delivery still waiting for a rider
        // counts as late too, so the tile and this list never disagree.
        late: [...waiting.items, ...active.items].filter((row) => row.isLate).sort(oldestFirst),
        problems: problems.items,
        waitingTotal: waiting.total ?? waiting.items.length,
        problemsTotal: problems.total ?? problems.items.length,
      });
      setAttentionError(null);
    } catch (error) {
      setAttentionError(error instanceof Error ? error.message : "Couldn't load the deliveries that need attention.");
    }
  }, [token]);

  useEffect(() => {
    void loadAttention();
  }, [loadAttention]);

  usePolling(() => void loadAttention(), ATTENTION_POLL_MS);

  const refreshAll = () => {
    void refreshOverview();
    void refreshAlerts();
    void loadAttention();
  };

  const openAssign = (row: DeliveryListItem) =>
    setAssignTarget({
      deliveryId: row.id,
      orderNumber: row.orderNumber,
      fleet: row.fleet,
      store: row.store,
      currentRiderId: row.rider?.courierId ?? null,
      tripKind: row.tripKind,
    });

  const riderAlerts = <OpenRiderAlerts alerts={alerts} error={alertsError} onChanged={refreshAlerts} />;

  if (overviewError && !overview) {
    return (
      <div className="space-y-4">
        {riderAlerts}
        <ErrorState description={overviewError} onRetry={() => void refreshOverview()} />
      </div>
    );
  }

  const ridersOnline = overview ? overview.ridersOnline.odos + overview.ridersOnline.vendor : 0;

  return (
    <div className="space-y-4">
      {riderAlerts}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-textMuted">Updates every 30 seconds while this tab is open.</p>
        <Button variant="secondary" onClick={refreshAll}>
          Refresh now
        </Button>
      </div>

      {overviewLoading && !overview ? (
        <SkeletonGrid
          count={6}
          className="grid grid-cols-1 gap-px overflow-hidden rounded-card sm:grid-cols-3 xl:grid-cols-6"
          tileClassName="h-24 rounded-none"
          variant="muted"
        />
      ) : overview ? (
        <div className="kpi-strip">
          <MetricStat
            label="Waiting for a rider"
            value={overview.awaitingRider.toLocaleString()}
            icon={Clock}
            caption={overview.awaitingRider ? "Not claimed yet" : "Every delivery has a rider"}
          />
          <MetricStat
            label="Late right now"
            value={overview.lateNow.toLocaleString()}
            icon={AlertTriangle}
            caption={overview.lateNow ? "Past their expected time" : "Nothing running late"}
          />
          <MetricStat label="On the road" value={overview.inProgress.toLocaleString()} icon={Truck} caption="Rider has it" />
          <MetricStat
            label="Delivered today"
            value={overview.deliveredToday.toLocaleString()}
            icon={CheckCircle2}
            caption={`${overview.failedToday.toLocaleString()} failed today`}
          />
          <MetricStat
            label="Riders online"
            value={ridersOnline.toLocaleString()}
            icon={Bike}
            caption={`${overview.ridersOnline.odos} ODOS, ${overview.ridersOnline.vendor} store riders`}
          />
          <MetricStat
            label="On time, last 7 days"
            value={formatRate(overview.onTimeRate7d)}
            icon={PackageX}
            caption={
              overview.avgMinutesToPickupToday !== null
                ? `Pickup takes ${formatMinutes(overview.avgMinutesToPickupToday)} on average today`
                : "No pickups yet today"
            }
          />
        </div>
      ) : null}

      {overview && overview.payMissingCount > 0 ? (
        <section
          aria-labelledby="pay-missing-title"
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-warning/40 bg-surface px-4 py-3.5"
        >
          <div className="flex min-w-0 flex-1 basis-[16rem] items-start gap-3">
            <WalletMinimal className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
            <div className="min-w-0">
              <h2 id="pay-missing-title" className="text-[13.5px] font-medium text-ink">
                Deliveries with no rider pay:{" "}
                <span className="tabular-nums">{overview.payMissingCount.toLocaleString()}</span>
              </h2>
              <p className="mt-0.5 text-[13px] text-textMuted">
                These were delivered from a pickup no active zone covers, and there is no default zone, so the rider
                was paid nothing. Add or widen a zone so it doesn&apos;t happen again, and sort out what these riders
                are owed.
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={() => navigate("/delivery/zones")} className="shrink-0">
            Open zones &amp; pricing
          </Button>
        </section>
      ) : null}

      {attentionError ? (
        <ErrorState
          title="Couldn't load what needs attention"
          description={attentionError}
          onRetry={() => void loadAttention()}
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
          <AttentionList
            title="Waiting for a rider"
            description="Longest waiting first."
            items={attention ? attention.waiting.slice(0, ATTENTION_LIMIT) : null}
            total={attention?.waitingTotal ?? 0}
            viewAllHref="/delivery/deliveries?status=awaiting"
            emptyText="Nothing is waiting. Every delivery has a rider."
            renderMeta={(row) => `waiting ${formatMinutes(minutesSince(row.createdAt))}`}
            onAssign={canAssign ? openAssign : undefined}
          />
          <AttentionList
            title="Running late"
            description="Past their expected time, oldest first."
            items={attention ? attention.late.slice(0, ATTENTION_LIMIT) : null}
            total={attention?.late.length ?? 0}
            viewAllHref="/delivery/deliveries?status=active"
            emptyText="Nothing is running late."
            renderMeta={(row) => (row.rider ? `with ${row.rider.fullName}` : "no rider")}
          />
          <AttentionList
            title="Problems to sort out"
            description="Failed, returning, unreachable customers and disputes."
            items={attention ? attention.problems.slice(0, ATTENTION_LIMIT) : null}
            total={attention?.problemsTotal ?? 0}
            viewAllHref="/delivery/deliveries?status=problem"
            emptyText="No delivery problems right now."
            renderMeta={(row) => `updated ${formatAgo(row.deliveredAt ?? row.pickedUpAt ?? row.acceptedAt ?? row.createdAt).toLowerCase()}`}
          />
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <SectionCard
          title="Rider applications"
          description="People who want to ride for ODOS. Store-invited riders are approved automatically."
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Figure
              label="Waiting for review"
              value={overview ? overview.pendingApplications.toLocaleString() : "—"}
              caption={overview?.pendingApplications ? "Check their documents, then approve or reject." : "You're up to date."}
            />
            <Button
              variant={overview?.pendingApplications ? "primary" : "secondary"}
              onClick={() => navigate("/delivery/riders/applications")}
            >
              Review applications
            </Button>
          </div>
        </SectionCard>

        <SectionCard title="Other delivery tools" description="Older screens that still do their own jobs.">
          <ul className="divide-y divide-lineSoft text-[13.5px]">
            <li className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="min-w-0">
                <p className="font-medium text-ink">Order pipeline</p>
                <p className="text-textMuted">Orders still in fulfilment, longest in their stage first.</p>
              </div>
              <Link
                to="/orders/delivery-ops"
                className="inline-flex min-h-9 items-center rounded-control border border-lineStrong px-3 font-medium text-ink hover:bg-surfaceMuted max-sm:min-h-11"
              >
                Open
              </Link>
            </li>
            <li className="flex flex-wrap items-center justify-between gap-2 pt-3">
              <div className="min-w-0">
                <p className="font-medium text-ink">Shopper delivery fees</p>
                <p className="text-textMuted">Prices by distance, free delivery and collecting. Separate from rider pay.</p>
              </div>
              <Link
                to="/delivery-settings"
                className="inline-flex min-h-9 items-center rounded-control border border-lineStrong px-3 font-medium text-ink hover:bg-surfaceMuted max-sm:min-h-11"
              >
                Open
              </Link>
            </li>
          </ul>
        </SectionCard>
      </div>

      <AssignRiderDialog
        target={assignTarget}
        onClose={() => setAssignTarget(null)}
        onAssigned={(name) => {
          setAssignTarget(null);
          showToast({ title: "Rider assigned", description: `${name} has been told about the delivery.`, tone: "success" });
          refreshAll();
        }}
      />
    </div>
  );
}

export default DeliveryOverviewPage;

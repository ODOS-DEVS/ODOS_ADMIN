import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";

import { OpenRiderAlerts } from "@/components/delivery/RiderAlerts";
import { DirectorySection } from "@/components/directory/DirectorySection";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useDeliveryOutlet } from "@/pages/delivery/DeliveryLayout";
import type { RiderAlert } from "@/types/delivery";
import { ALERT_KIND_META } from "@/utils/deliveryLabels";
import { formatDateTime } from "@/utils/format";

export function RiderAlertsPage() {
  const navigate = useNavigate();
  const { alerts, alertsError, refreshAlerts } = useDeliveryOutlet();
  const closed = alerts?.filter((alert) => !alert.isOpen) ?? [];
  const nobodyWaiting = alerts !== null && !alertsError && closed.length === alerts.length;

  const columns = useMemo<Array<DirectoryColumn<RiderAlert>>>(
    () => [
      {
        key: "rider",
        header: "Rider",
        className: "min-w-[11rem]",
        render: (alert) => (
          <Link
            to={`/delivery/riders/${alert.rider.courierId}`}
            className="font-medium text-ink underline-offset-2 hover:underline"
          >
            {alert.rider.fullName}
          </Link>
        ),
      },
      {
        key: "kind",
        header: "What happened",
        className: "min-w-[12rem]",
        render: (alert) => (
          <div>
            <StatePill {...ALERT_KIND_META[alert.kind]} />
            {alert.note ? <p className="mt-0.5 text-xs text-textMuted">{alert.note}</p> : null}
          </div>
        ),
      },
      {
        key: "rescuer",
        header: "Rider sent",
        className: "min-w-[9rem]",
        render: (alert) => alert.rescuer?.fullName ?? <span className="text-textMuted">Nobody</span>,
      },
      {
        key: "created",
        header: "Asked for help",
        className: "whitespace-nowrap",
        render: (alert) => <span className="tabular-nums">{formatDateTime(alert.createdAt)}</span>,
      },
      {
        key: "closed",
        header: "Dealt with",
        className: "whitespace-nowrap",
        render: (alert) => <span className="tabular-nums">{alert.closedAt ? formatDateTime(alert.closedAt) : "—"}</span>,
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-textMuted">Updates every 10 seconds while this tab is open.</p>
        <Button variant="secondary" onClick={() => void refreshAlerts()}>
          Refresh now
        </Button>
      </div>

      <OpenRiderAlerts alerts={alerts} error={alertsError} onChanged={refreshAlerts} />

      {nobodyWaiting ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState
            title="No rider has asked for help"
            description="When a rider presses the danger button or breaks down with packages on board, they show here at once. If you were told a rider's phone went quiet, find that order in Deliveries and call them."
            action={
              <Button variant="secondary" onClick={() => navigate("/delivery/deliveries?status=active")}>
                Deliveries on the road
              </Button>
            }
          />
        </div>
      ) : null}

      {alerts === null && alertsError ? null : (
        <DirectorySection
          cardTitle="Dealt with"
          count={closed.length}
          listSummary="Alerts from the last two days."
          columns={columns}
          data={closed}
          keyExtractor={(alert) => alert.id}
          isLoading={alerts === null}
          emptyTitle="Nothing in the last two days"
          emptyDescription="Alerts move here once they are dealt with."
        />
      )}
    </div>
  );
}

export default RiderAlertsPage;

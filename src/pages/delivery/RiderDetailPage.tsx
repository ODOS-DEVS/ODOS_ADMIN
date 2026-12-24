import { ExternalLink, ListChecks, PauseCircle, Phone, PlayCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { getRider } from "@/api/deliveryAdminApi";
import { AdminDetailHeader, AdminPageSkeleton, HeaderActionButton } from "@/components/admin/AdminShell";
import { buildDeliveryColumns } from "@/components/delivery/deliveryColumns";
import { DeliveryAccessNotice, OnlineState } from "@/components/delivery/DeliveryUi";
import { RiderStatusDialogs, type RiderStatusTarget } from "@/components/delivery/RiderStatusDialogs";
import { DirectoryTable } from "@/components/directory/DirectoryTable";
import { MetricStat } from "@/components/directory/MetricStat";
import { DetailField, DetailFields } from "@/components/ui/DetailList";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useRecordDetail } from "@/hooks/useRecordDetail";
import type { RiderDetail } from "@/types/delivery";
import { formatAgo, formatMinutes, formatRate, vehicleLabel } from "@/utils/deliveryLabels";
import { formatDate, formatDateTime } from "@/utils/format";
import { formatMoney } from "@/utils/money";

/** "Expired", "Expires in 12 days", or null when it's comfortably in date. */
function licenceWarning(expiresAt: string | null): { tone: "danger" | "warning"; text: string } | null {
  if (!expiresAt) return null;
  const days = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000);
  if (!Number.isFinite(days)) return null;
  if (days < 0) return { tone: "danger", text: `Their licence expired on ${formatDate(expiresAt)}.` };
  if (days <= 30) return { tone: "warning", text: `Their licence expires in ${days} day${days === 1 ? "" : "s"}, on ${formatDate(expiresAt)}.` };
  return null;
}

export function RiderDetailPage() {
  const { courierId = "" } = useParams();
  const navigate = useNavigate();
  const { can, deniedReason } = useAdminPermissions();
  const canView = can("delivery.view");
  const canManage = can("delivery.manage_personnel");
  const [statusTarget, setStatusTarget] = useState<RiderStatusTarget | null>(null);

  const { record: rider, isLoading, isRefreshing, error, reload } = useRecordDetail<RiderDetail>({
    id: courierId,
    loadDetail: getRider,
    enabled: canView,
  });

  const columns = useMemo(
    () =>
      buildDeliveryColumns({
        onOpen: (row) => navigate(`/delivery/deliveries/${row.id}`),
        onOpenOrder: (row) => navigate(`/orders/full/${row.orderId}`),
        omit: ["rider"],
      }),
    [navigate],
  );

  if (!canView) {
    return <DeliveryAccessNotice reason={deniedReason("deliveryView") ?? "You need the View deliveries permission."} />;
  }
  if (isLoading) return <AdminPageSkeleton blocks={2} />;
  if (error || !rider) {
    return <ErrorState description={error ?? "This rider couldn't be found."} onRetry={() => void reload()} />;
  }

  const suspended = rider.status === "suspended";
  const licence = licenceWarning(rider.licenceExpiresAt);
  const stats = rider.stats30d;
  const mapHref =
    rider.currentLatitude !== null && rider.currentLongitude !== null
      ? `https://www.google.com/maps/search/?api=1&query=${rider.currentLatitude},${rider.currentLongitude}`
      : null;

  return (
    <div className="space-y-4">
      <AdminDetailHeader
        eyebrow="Rider"
        title={rider.fullName}
        description={
          rider.vendor
            ? `Rides for ${rider.vendor.name}${rider.joinedAt ? ` since ${formatDate(rider.joinedAt)}` : ""}`
            : `ODOS rider${rider.joinedAt ? ` since ${formatDate(rider.joinedAt)}` : ""}`
        }
        backRoute="/delivery/riders"
        backLabel="Riders"
        onRefresh={() => void reload(true)}
        refreshing={isRefreshing}
        actions={
          <>
            {rider.phoneNumber ? (
              <HeaderActionButton
                variant="secondary"
                leftIcon={<Phone className="size-4" />}
                onClick={() => {
                  window.location.href = `tel:${rider.phoneNumber}`;
                }}
              >
                Call
              </HeaderActionButton>
            ) : null}
            <HeaderActionButton
              variant="secondary"
              leftIcon={<ListChecks className="size-4" />}
              onClick={() => navigate(`/delivery/deliveries?courier_id=${encodeURIComponent(rider.courierId)}`)}
            >
              All their deliveries
            </HeaderActionButton>
            {canManage ? (
              suspended ? (
                <HeaderActionButton
                  leftIcon={<PlayCircle className="size-4" />}
                  onClick={() => setStatusTarget({ courierId: rider.courierId, fullName: rider.fullName, action: "reinstate" })}
                >
                  Reinstate
                </HeaderActionButton>
              ) : (
                <HeaderActionButton
                  variant="danger"
                  leftIcon={<PauseCircle className="size-4" />}
                  onClick={() =>
                    setStatusTarget({
                      courierId: rider.courierId,
                      fullName: rider.fullName,
                      action: "suspend",
                      activeDeliveryId: rider.activeDeliveryId,
                    })
                  }
                >
                  Suspend
                </HeaderActionButton>
              )
            ) : null}
          </>
        }
      />

      {suspended ? (
        <InlineAlert tone="danger">
          <span className="font-medium">Suspended{rider.suspendedAt ? ` on ${formatDateTime(rider.suspendedAt)}` : ""}.</span>{" "}
          {rider.suspendedReason ?? "No reason was recorded."} They can't go online or take deliveries.
        </InlineAlert>
      ) : null}
      {licence ? <InlineAlert tone={licence.tone}>{licence.text} Ask them to upload a new one.</InlineAlert> : null}
      {!canManage ? <InlineAlert>{deniedReason("deliveryManagePersonnel")}</InlineAlert> : null}

      <div>
        <h2 className="mb-2 text-[13.5px] font-medium text-textMuted">Last 30 days</h2>
        <div className="kpi-strip">
          <MetricStat label="Delivered" value={stats.delivered.toLocaleString()} icon={ListChecks} />
          <MetricStat label="Failed" value={stats.failed.toLocaleString()} icon={ListChecks} />
          <MetricStat label="Cancelled" value={stats.cancelled.toLocaleString()} icon={ListChecks} />
          <MetricStat label="On time" value={formatRate(stats.onTimeRate)} icon={ListChecks} />
          <MetricStat
            label="Time to pickup"
            value={formatMinutes(stats.avgMinutesToPickup)}
            icon={ListChecks}
            caption="Average, claim to pickup"
          />
          <MetricStat
            label="Earned"
            value={stats.earnings !== null ? formatMoney(stats.earnings) : "—"}
            icon={ListChecks}
            caption="Rider pay on delivered orders"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <SectionCard
          title="Recent deliveries"
          description="Their last ten."
          bodyClassName="p-0"
          action={
            rider.recentDeliveries.length > 0 ? (
              <Link
                to={`/delivery/deliveries?courier_id=${encodeURIComponent(rider.courierId)}`}
                className="inline-flex min-h-9 items-center rounded-control px-2 text-[13.5px] font-medium text-ink2 underline-offset-2 hover:text-ink hover:underline max-sm:min-h-11"
              >
                See all
              </Link>
            ) : null
          }
        >
          <DirectoryTable
            columns={columns}
            data={rider.recentDeliveries}
            keyExtractor={(row) => row.id}
            onRowClick={(row) => navigate(`/delivery/deliveries/${row.id}`)}
            emptyState={
              <EmptyState
                title="No deliveries yet"
                description={
                  suspended
                    ? "Reinstate them and they can start taking deliveries."
                    : "Their deliveries show here once they claim or are given one."
                }
              />
            }
          />
        </SectionCard>

        <div className="min-w-0 space-y-4">
          <SectionCard title="Profile">
            <DetailFields className="-my-2.5">
              <DetailField label="Now" value={<OnlineState isOnline={rider.isOnline} suspended={suspended} />} />
              <DetailField
                label="Current delivery"
                value={
                  rider.activeDeliveryId ? (
                    <Link to={`/delivery/deliveries/${rider.activeDeliveryId}`} className="underline-offset-2 hover:underline">
                      Open it
                    </Link>
                  ) : (
                    "None"
                  )
                }
              />
              <DetailField label="Phone" value={rider.phoneNumber ?? "—"} />
              <DetailField
                label="Rides for"
                value={
                  rider.vendor ? (
                    <Link to={`/stores/full/${rider.vendor.id}`} className="underline-offset-2 hover:underline">
                      {rider.vendor.name}
                    </Link>
                  ) : (
                    "ODOS"
                  )
                }
              />
              <DetailField label="Vehicle" value={vehicleLabel(rider.vehicleType)} />
              <DetailField label="Plate" value={rider.plateNumber ?? "—"} />
              <DetailField label="Rating" value={rider.rating !== null ? rider.rating.toFixed(1) : "No ratings yet"} />
              <DetailField label="All-time deliveries" value={rider.totalDeliveries.toLocaleString()} />
              <DetailField label="Licence expires" value={rider.licenceExpiresAt ? formatDate(rider.licenceExpiresAt) : "—"} />
              <DetailField
                label="Application"
                value={
                  rider.applicationId ? (
                    <Link to={`/delivery/applications/${rider.applicationId}`} className="underline-offset-2 hover:underline">
                      View application
                    </Link>
                  ) : (
                    "—"
                  )
                }
              />
            </DetailFields>
          </SectionCard>

          <SectionCard title="Last known location">
            <p className="text-[13.5px] text-ink">
              {rider.locationUpdatedAt ? `Updated ${formatAgo(rider.locationUpdatedAt).toLowerCase()}` : "Never shared"}
            </p>
            {mapHref ? (
              <a
                href={mapHref}
                target="_blank"
                rel="noreferrer"
                className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-ink2 underline-offset-2 hover:text-ink hover:underline max-sm:min-h-11"
              >
                <ExternalLink className="size-3.5" aria-hidden />
                Open in Maps
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : null}
          </SectionCard>
        </div>
      </div>

      <RiderStatusDialogs
        target={statusTarget}
        onClose={() => setStatusTarget(null)}
        onDone={() => {
          setStatusTarget(null);
          void reload(true);
        }}
      />
    </div>
  );
}

export default RiderDetailPage;

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { getTripBoard } from "@/api/deliveryAdminApi";
import { CallLink, DeliveryStatusPill, MoneyValue } from "@/components/delivery/DeliveryUi";
import { DirectorySection } from "@/components/directory/DirectorySection";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { SegmentedTabs } from "@/components/directory/SegmentedTabs";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { SkeletonGrid } from "@/components/ui/Skeleton";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { usePolling } from "@/hooks/usePolling";
import type { DayBooking, DeliveryTrip, TripBoard, TripPackage, WaitingDayOrders } from "@/types/delivery";
import { BOOKING_STATUS_META, TRIP_KIND_META, TRIP_STATUS_META, formatDay, formatKm } from "@/utils/deliveryLabels";
import { formatDateTime } from "@/utils/format";

const TRIPS_POLL_MS = 30_000;

type View = "live" | "over";

const isOver = (trip: DeliveryTrip) => trip.status === "done" || trip.status === "cancelled";

/** Packages grouped by the stop they share, in riding order. */
function stopsOf(packages: TripPackage[], place: (item: TripPackage) => number) {
  const stops = new Map<number, TripPackage[]>();
  for (const item of [...packages].sort((a, b) => place(a) - place(b))) {
    stops.set(place(item), [...(stops.get(place(item)) ?? []), item]);
  }
  return [...stops.values()];
}

function TripStop({ number, title, children }: { number: number; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3 py-2">
      <span
        className="grid size-6 shrink-0 place-items-center rounded-full border border-lineStrong text-[12px] font-medium tabular-nums text-ink2"
        aria-hidden
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[13.5px] text-ink [overflow-wrap:anywhere]">{title}</p>
        {children}
      </div>
    </li>
  );
}

function TripCard({ trip }: { trip: DeliveryTrip }) {
  const kind = TRIP_KIND_META[trip.kind];
  const status = TRIP_STATUS_META[trip.status];
  const collect = stopsOf(trip.packages, (item) => item.pickupStop);
  const deliver = stopsOf(trip.packages, (item) => item.dropoffStop);
  const asked = trip.status === "offered";
  return (
    <li className="min-w-0 rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5 border-b border-lineSoft px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-display text-base font-semibold leading-6 text-ink">{kind.label}</h3>
          <p className="text-[13px] text-textMuted">
            {trip.runDate ? `${formatDay(trip.runDate)}, ` : ""}
            {trip.zone?.name ?? "No area"}, made {formatDateTime(trip.createdAt)}
          </p>
        </div>
        <StatePill label={status.label} tone={status.tone} />
      </div>

      <div className="space-y-3 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
          {trip.rider ? (
            <>
              <div className="min-w-0">
                <Link
                  to={`/delivery/riders/${trip.rider.courierId}`}
                  className="font-medium text-ink underline-offset-2 hover:underline"
                >
                  {trip.rider.fullName}
                </Link>
                {asked ? (
                  <p className="text-[12.5px] text-textMuted">
                    Has been asked{trip.respondBy ? `, answers by ${formatDateTime(trip.respondBy)}` : ""}
                  </p>
                ) : null}
              </div>
              {trip.rider.phoneNumber ? <CallLink phone={trip.rider.phoneNumber} /> : null}
            </>
          ) : (
            <p className="text-textMuted">No rider yet</p>
          )}
        </div>

        <dl className="grid grid-cols-3 gap-3 rounded-control bg-surfaceMuted px-3.5 py-2.5 text-[13.5px]">
          <div className="min-w-0">
            <dt className="text-[12.5px] text-textMuted">Rider pay</dt>
            <dd className="text-ink"><MoneyValue value={trip.riderPayAmount} fallback="Not set" /></dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12.5px] text-textMuted">Distance</dt>
            <dd className="tabular-nums text-ink">{formatKm(trip.distanceKm)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[12.5px] text-textMuted">Packages</dt>
            <dd className="tabular-nums text-ink">{trip.packages.length}</dd>
          </div>
        </dl>

        {trip.packages.length === 0 ? (
          <p className="text-[13.5px] text-textMuted">Every package was taken off this trip.</p>
        ) : (
          <ol aria-label="Stops" className="divide-y divide-lineSoft">
            {collect.map((packages, index) => (
              <TripStop
                key={`collect-${index}`}
                number={index + 1}
                title={`Collect from ${packages[0].shop ?? "the store"}${packages.length > 1 ? `, ${packages.length} packages` : ""}`}
              />
            ))}
            {deliver.map((packages, index) => (
              <TripStop
                key={`deliver-${index}`}
                number={collect.length + index + 1}
                title={`Deliver to ${packages[0].area ?? "the customer"}`}
              >
                <ul className="mt-1 space-y-1.5">
                  {packages.map((item) => (
                    <li key={item.deliveryId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                      <Link
                        to={`/delivery/deliveries/${item.deliveryId}`}
                        className="min-w-0 text-[13px] text-ink2 underline underline-offset-2 [overflow-wrap:anywhere] hover:text-ink max-sm:py-2"
                      >
                        {item.orderNumber}
                        {item.shop ? `, ${item.shop}` : ""}
                      </Link>
                      <DeliveryStatusPill status={item.status} />
                    </li>
                  ))}
                </ul>
              </TripStop>
            ))}
          </ol>
        )}
      </div>
    </li>
  );
}

const waitingColumns: Array<DirectoryColumn<WaitingDayOrders>> = [
  {
    key: "zone",
    header: "Area",
    render: (row) => <span className="font-medium">{row.zone ?? "No pay zone"}</span>,
  },
  { key: "date", header: "Day", render: (row) => (row.date ? formatDay(row.date) : "No day set") },
  {
    key: "orders",
    header: "Orders",
    className: "w-[6rem] text-right [&]:text-right",
    render: (row) => <span className="tabular-nums">{row.orders.toLocaleString()}</span>,
  },
];

const bookingColumns: Array<DirectoryColumn<DayBooking>> = [
  {
    key: "rider",
    header: "Rider",
    className: "min-w-[10rem]",
    render: (booking) => (
      <div className="min-w-0">
        <Link
          to={`/delivery/riders/${booking.rider.courierId}`}
          className="font-medium text-ink underline-offset-2 hover:underline"
        >
          {booking.rider.fullName}
        </Link>
        {booking.rider.phoneNumber ? <p className="text-xs text-textMuted">{booking.rider.phoneNumber}</p> : null}
      </div>
    ),
  },
  { key: "date", header: "Day", className: "whitespace-nowrap", render: (booking) => formatDay(booking.runDate) },
  { key: "zone", header: "Area", render: (booking) => booking.zone?.name ?? "—" },
  { key: "status", header: "Status", render: (booking) => <StatePill {...BOOKING_STATUS_META[booking.status]} /> },
];

export function TripsPage() {
  const { token } = useAdminAuth();
  const [params, setParams] = useSearchParams();
  const wantedId = params.get("trip");
  const [board, setBoard] = useState<TripBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("live");

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setBoard(await getTripBoard(token));
      setError(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn't load the trips.");
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  usePolling(() => void load(), TRIPS_POLL_MS);

  const { live, over } = useMemo(() => {
    const trips = board?.trips ?? [];
    return { live: trips.filter((trip) => !isOver(trip)), over: trips.filter(isOver) };
  }, [board]);

  if (!board) {
    return error ? (
      <ErrorState description={error} onRetry={() => void load()} />
    ) : (
      <SkeletonGrid count={4} className="grid grid-cols-1 gap-4 xl:grid-cols-2" tileClassName="h-64 rounded-card" />
    );
  }

  const wanted = wantedId ? board.trips.filter((trip) => trip.id === wantedId) : null;
  const shown = wanted ?? (view === "live" ? live : over);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-textMuted">Updates every 30 seconds while this tab is open.</p>
        <Button variant="secondary" onClick={() => void load()}>
          Refresh now
        </Button>
      </div>

      {error ? <InlineAlert tone="danger">These may be out of date. {error}</InlineAlert> : null}

      <section aria-label="Trips" className="space-y-4">
        {wanted ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13.5px] text-ink">Showing one trip.</p>
            <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>
              Show all trips
            </Button>
          </div>
        ) : (
          <SegmentedTabs<View>
            ariaLabel="Trips"
            value={view}
            onChange={setView}
            tabs={[
              { value: "live", label: "Live", count: live.length },
              { value: "over", label: "Over, last two days", count: over.length },
            ]}
          />
        )}
        {shown.length > 0 ? (
          <ul className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
            {shown.map((trip) => (
              <TripCard key={trip.id} trip={trip} />
            ))}
          </ul>
        ) : (
          <div className="rounded-card border border-line bg-surface">
            {wanted ? (
              <EmptyState
                title="This trip isn't listed any more"
                description="Trips that are over stay here for two days. Its deliveries are still in Deliveries."
              />
            ) : view === "live" ? (
              <EmptyState
                title="No live trips"
                description="When one rider collects from several stores for an order, or takes a whole day of orders, it shows here."
              />
            ) : (
              <EmptyState title="No trip ended in the last two days" description="Finished and cancelled trips show here for two days." />
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <DirectorySection
          cardTitle="Paid orders waiting"
          count={board.waiting.reduce((sum, row) => sum + row.orders, 0)}
          listSummary="Day orders with no rider yet, by area and day."
          columns={waitingColumns}
          data={board.waiting}
          keyExtractor={(row) => `${row.zone}-${row.date}`}
          emptyTitle="No day orders are waiting"
          emptyDescription="Paid orders for day delivery show here until a rider has them."
        />
        <DirectorySection
          cardTitle="Days riders booked"
          count={board.bookings.length}
          listSummary="Who rides where, from today on."
          columns={bookingColumns}
          data={board.bookings}
          keyExtractor={(booking) => booking.id}
          emptyTitle="Nobody has booked a day"
          emptyDescription="Riders book a day and an area in their app."
        />
      </div>
    </div>
  );
}

export default TripsPage;

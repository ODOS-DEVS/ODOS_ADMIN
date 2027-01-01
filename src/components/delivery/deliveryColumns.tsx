import { ExternalLink, PackageSearch, UserPlus } from "lucide-react";

import { DeliveryStatusPill, FleetTag, MoneyValue, TripTag } from "@/components/delivery/DeliveryUi";
import type { DirectoryColumn } from "@/components/directory/DirectoryTable";
import { RowMenu, type RowMenuItem } from "@/components/ui/RowMenu";
import type { DeliveryListItem } from "@/types/delivery";
import { PRE_PICKUP_STATUSES, formatKm, formatMinutes, minutesSince } from "@/utils/deliveryLabels";
import { formatDateTime } from "@/utils/format";

const AWAITING = new Set(["pending_assignment", "offered"]);

/** The one time that matters for where a delivery is now. */
export function deliveryTiming(row: DeliveryListItem, now = Date.now()): { label: string; value: string } {
  if (row.deliveredAt) return { label: "Delivered", value: formatDateTime(row.deliveredAt) };
  if (AWAITING.has(row.status)) {
    return { label: "Waiting", value: formatMinutes(minutesSince(row.createdAt, now)) };
  }
  if (row.pickedUpAt) return { label: "Picked up", value: formatDateTime(row.pickedUpAt) };
  if (row.acceptedAt) return { label: "Rider since", value: formatDateTime(row.acceptedAt) };
  return { label: "Created", value: formatDateTime(row.createdAt) };
}

/**
 * Columns for any list of deliveries (the Deliveries page, a rider's recent
 * deliveries). `omit` drops columns that would repeat the page's subject —
 * the rider column on that rider's own page, say.
 */
export function buildDeliveryColumns({
  onOpen,
  onOpenOrder,
  onAssign,
  canAssign,
  omit = [],
}: {
  onOpen: (row: DeliveryListItem) => void;
  onOpenOrder?: (row: DeliveryListItem) => void;
  onAssign?: (row: DeliveryListItem) => void;
  canAssign?: boolean;
  omit?: Array<"rider" | "store" | "actions">;
}): Array<DirectoryColumn<DeliveryListItem>> {
  const columns: Array<DirectoryColumn<DeliveryListItem>> = [
    {
      key: "order",
      header: "Order",
      className: "min-w-[11rem]",
      render: (row) => (
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => onOpen(row)}
            className="truncate text-left font-medium text-ink underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {row.orderNumber}
          </button>
          {!omit.includes("store") ? (
            <p className="truncate text-xs text-textMuted">{row.store?.name ?? "Unknown store"}</p>
          ) : null}
          {row.tripKind ? <TripTag kind={row.tripKind} /> : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      className: "min-w-[11rem]",
      render: (row) => <DeliveryStatusPill status={row.status} isLate={row.isLate} />,
    },
  ];

  if (!omit.includes("rider")) {
    columns.push({
      key: "rider",
      header: "Rider",
      className: "min-w-[10rem] max-w-[14rem]",
      render: (row) =>
        row.rider ? (
          <div className="min-w-0">
            <p className="truncate text-ink">{row.rider.fullName}</p>
            {row.rider.phoneNumber ? <p className="truncate text-xs text-textMuted">{row.rider.phoneNumber}</p> : null}
          </div>
        ) : (
          <span className="text-textMuted">No rider yet</span>
        ),
    });
  }

  columns.push(
    {
      key: "fleet",
      header: "Carried by",
      className: "w-[7rem]",
      render: (row) => <FleetTag fleet={row.fleet} short />,
    },
    {
      key: "dropoff",
      header: "Drop-off",
      className: "min-w-[9rem] max-w-[13rem]",
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-ink">{row.dropoffArea ?? "—"}</p>
          <p className="truncate text-xs text-textMuted">
            {row.zone ? `${row.zone.name} zone` : "No pay zone"}, {formatKm(row.distanceKm)}
          </p>
        </div>
      ),
    },
    {
      key: "pay",
      header: "Rider pay",
      className: "w-[7rem] whitespace-nowrap text-right [&]:text-right",
      render: (row) => <MoneyValue value={row.riderPayAmount} fallback="Not set" />,
    },
    {
      key: "timing",
      header: "Time",
      className: "w-[10rem] whitespace-nowrap",
      render: (row) => {
        const timing = deliveryTiming(row);
        return (
          <div>
            <p className="text-xs text-textMuted">{timing.label}</p>
            <p className="tabular-nums text-ink">{timing.value}</p>
          </div>
        );
      },
    },
  );

  if (!omit.includes("actions")) {
    columns.push({
      key: "actions",
      header: "Actions",
      className: "w-[3.5rem] text-right",
      render: (row) => {
        const items: RowMenuItem[] = [
          {
            key: "open",
            label: "Open delivery",
            icon: <PackageSearch />,
            onSelect: () => onOpen(row),
          },
        ];
        if (onOpenOrder) {
          items.push({ key: "order", label: "Open the order", icon: <ExternalLink />, onSelect: () => onOpenOrder(row) });
        }
        if (onAssign && canAssign && PRE_PICKUP_STATUSES.has(row.status)) {
          items.push({
            key: "assign",
            label: row.rider ? "Assign a different rider" : "Assign a rider",
            icon: <UserPlus />,
            onSelect: () => onAssign(row),
          });
        }
        return (
          <div className="flex justify-end">
            <RowMenu items={items} label={`Actions for order ${row.orderNumber}`} />
          </div>
        );
      },
    });
  }

  return columns;
}

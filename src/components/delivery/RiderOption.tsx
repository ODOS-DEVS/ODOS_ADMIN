import clsx from "clsx";
import { Star } from "lucide-react";
import type { ReactNode } from "react";

import { OnlineState } from "@/components/delivery/DeliveryUi";
import type { RiderListItem } from "@/types/delivery";
import { formatAgo, vehicleLabel } from "@/utils/deliveryLabels";

/** One rider in a "choose a rider" list: a radio button with what helps someone decide. */
export function RiderOption({
  rider,
  checked,
  disabled = false,
  disabledNote,
  recommended = false,
  details,
  onSelect,
}: {
  rider: RiderListItem;
  checked: boolean;
  disabled?: boolean;
  /** Why it can't be chosen, in brackets after the name. */
  disabledNote?: string;
  recommended?: boolean;
  details?: ReactNode;
  onSelect: () => void;
}) {
  return (
    <li>
      <label
        className={clsx(
          "flex min-h-14 cursor-pointer items-start gap-3 px-3.5 py-3 transition-colors",
          checked ? "bg-accentSoft/60" : "hover:bg-surfaceMuted",
          disabled && "cursor-not-allowed opacity-60",
        )}
      >
        <input
          type="radio"
          name="choose-rider"
          value={rider.courierId}
          checked={checked}
          disabled={disabled}
          onChange={onSelect}
          className="mt-1 size-4 shrink-0 accent-accent"
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="min-w-0 truncate text-[14px] font-medium text-ink">
              {rider.fullName}
              {disabled && disabledNote ? <span className="font-normal text-textMuted"> ({disabledNote})</span> : null}
              {recommended ? (
                <span className="ml-2 rounded-full bg-success-soft px-2 py-0.5 text-[12px] font-medium text-success-text">
                  Best choice
                </span>
              ) : null}
            </span>
            <OnlineState isOnline={rider.isOnline} />
          </span>
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-textMuted">
            {details}
            <span>
              {vehicleLabel(rider.vehicleType)}
              {rider.plateNumber ? `, ${rider.plateNumber}` : ""}
            </span>
            <span className="tabular-nums">{rider.totalDeliveries} {rider.totalDeliveries === 1 ? "delivery" : "deliveries"}</span>
            {rider.rating !== null ? (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Star className="size-3" aria-hidden />
                {rider.rating.toFixed(1)}
                <span className="sr-only"> rating</span>
              </span>
            ) : null}
            {rider.activeDeliveryId ? <span className="text-warning-text">Already carrying a delivery</span> : null}
            {!rider.isOnline && rider.locationUpdatedAt ? (
              <span>Last seen {formatAgo(rider.locationUpdatedAt).toLowerCase()}</span>
            ) : null}
          </span>
        </span>
      </label>
    </li>
  );
}

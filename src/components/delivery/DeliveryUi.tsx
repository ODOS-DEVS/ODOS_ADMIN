import clsx from "clsx";
import { ExternalLink, Phone, ShieldOff, Waypoints } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";

import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Modal } from "@/components/ui/Modal";
import type { DeliveryFleet, DeliveryStatus, TripKind, VendorDeliveryMode } from "@/types/delivery";
import {
  DELIVERY_MILESTONES,
  FLEET_LABELS,
  FLEET_SHORT_LABELS,
  MODE_META,
  TRIP_KIND_META,
  deliveryStatusLabel,
  deliveryStatusTone,
} from "@/utils/deliveryLabels";
import { formatMoney } from "@/utils/money";

/**
 * When a short trip pays the zone minimum, base + distance (+ bonus) comes to
 * less than the total. Returns that difference so a breakdown still adds up.
 */
export function minimumTopUp(
  breakdown: { base: number | null; distance: number | null; bonus: number | null } | null | undefined,
  total: number | null | undefined,
): number | null {
  if (!breakdown || total === null || total === undefined) return null;
  const parts = (breakdown.base ?? 0) + (breakdown.distance ?? 0) + (breakdown.bonus ?? 0);
  const gap = Math.round((total - parts) * 100) / 100;
  return gap > 0 ? gap : null;
}

/** A delivery's status as dot + words, with a "Late" marker when it is overdue. */
export function DeliveryStatusPill({ status, isLate = false }: { status: string; isLate?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <StatePill label={deliveryStatusLabel(status)} tone={deliveryStatusTone(status)} />
      {isLate ? <LateMarker /> : null}
    </span>
  );
}

export function LateMarker() {
  return (
    <span className="inline-flex items-center rounded-chip border border-dangerLine px-1.5 text-[12px] font-medium leading-5 text-danger-text">
      Late
    </span>
  );
}

/** Marks a package that travels with others. */
export function TripTag({ kind }: { kind: TripKind }) {
  return (
    <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink2">
      <Waypoints className="size-3 shrink-0" aria-hidden />
      {TRIP_KIND_META[kind].label}
    </span>
  );
}

export function MapLink({
  latitude,
  longitude,
  label,
  className = "mt-1 inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-ink2 underline-offset-2 hover:text-ink hover:underline max-sm:min-h-11",
}: {
  latitude: number | null;
  longitude: number | null;
  label: string;
  className?: string;
}) {
  if (latitude === null || longitude === null) return null;
  return (
    <a
      href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`}
      target="_blank"
      rel="noreferrer"
      className={className}
    >
      <ExternalLink className="size-3.5" aria-hidden />
      {label}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** A link that looks like a secondary button. */
export const LINK_BUTTON =
  "inline-flex min-h-9 items-center gap-1.5 rounded-control border border-lineStrong bg-surface px-3 text-[13.5px] font-medium text-ink hover:bg-surfaceMuted max-sm:min-h-11";

export function CallLink({ phone, className = LINK_BUTTON }: { phone: string; className?: string }) {
  return (
    <a href={`tel:${phone}`} className={className}>
      <Phone className="size-3.5" aria-hidden />
      Call {phone}
    </a>
  );
}

/** Who carries it. Plain text with a quiet marker; not a coloured pill. */
export function FleetTag({ fleet, short = false }: { fleet: DeliveryFleet; short?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] text-ink">
      <span
        className={clsx(
          "size-[7px] shrink-0 rounded-[2px]",
          fleet === "odos" ? "bg-accent" : "bg-ink2",
        )}
        aria-hidden
      />
      {short ? FLEET_SHORT_LABELS[fleet] : FLEET_LABELS[fleet]}
    </span>
  );
}

export function ModeTag({ mode }: { mode: VendorDeliveryMode }) {
  return <StatePill label={MODE_META[mode].label} tone={MODE_META[mode].tone} />;
}

/** Online state of a rider: a green dot and "Online", or a grey one and "Offline". */
export function OnlineState({ isOnline, suspended = false }: { isOnline: boolean; suspended?: boolean }) {
  if (suspended) return <StatePill label="Suspended" tone="danger" />;
  return <StatePill label={isOnline ? "Online" : "Offline"} tone={isOnline ? "success" : "neutral"} />;
}

export function MoneyValue({ value, fallback = "—" }: { value: number | null | undefined; fallback?: string }) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return <span className="text-textMuted">{fallback}</span>;
  }
  return <span className="tabular-nums">{formatMoney(value)}</span>;
}

/**
 * How far a delivery has got, as five milestones. Cancelled and the problem
 * states leave the sequence, so they are drawn as a struck rail instead of a
 * partly filled one that would wrongly imply progress.
 */
export function DeliveryRail({ status }: { status: string }) {
  const problem = ["cancelled", "delivery_failed", "customer_unavailable", "return_required", "returning_to_vendor", "returned", "disputed"].includes(status);
  const reached = DELIVERY_MILESTONES.filter((milestone) => milestone.reachedBy.includes(status as DeliveryStatus)).length;
  const done = status === "delivered";

  return (
    <div className="space-y-2">
      <ol
        className="grid grid-cols-5 gap-1"
        aria-label={problem ? deliveryStatusLabel(status) : `${reached} of ${DELIVERY_MILESTONES.length} steps done`}
      >
        {DELIVERY_MILESTONES.map((milestone, index) => {
          const isReached = !problem && index < reached;
          const isNext = !problem && index === reached;
          return (
            <li key={milestone.label} className="min-w-0">
              <span
                className={clsx(
                  "block h-1 rounded-[2px]",
                  problem
                    ? "bg-danger/35"
                    : done
                      ? "bg-success"
                      : isReached
                        ? "bg-ink2"
                        : isNext
                          ? "bg-info/45"
                          : "bg-navSelected",
                )}
                aria-hidden
              />
              <span
                className={clsx(
                  "mt-1.5 block truncate text-[12px] max-sm:hidden",
                  isReached || done ? "text-ink" : "text-textMuted",
                )}
              >
                {milestone.label}
                <span className="sr-only">{isReached || done ? " (done)" : " (not yet)"}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Shown in place of a page's content when the admin lacks the permission it needs. */
export function DeliveryAccessNotice({ reason }: { reason: string }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-3 rounded-card border border-line bg-surface px-6 py-12 text-center">
      <ShieldOff className="size-5 text-warning-text" aria-hidden />
      <h2 className="font-display text-base font-semibold text-ink">You can't see this yet</h2>
      <p className="text-[13.5px] text-textMuted">
        {reason} Ask a super admin to add it in Roles &amp; permissions.
      </p>
    </div>
  );
}

/** One labelled figure in a card body (not a KPI strip). */
export function Figure({ label, value, caption }: { label: string; value: ReactNode; caption?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-textMuted">{label}</p>
      <p className="figure mt-1 text-[19px] font-semibold leading-6 text-ink [overflow-wrap:anywhere]">{value}</p>
      {caption ? <p className="mt-0.5 text-[12.5px] text-textMuted">{caption}</p> : null}
    </div>
  );
}

/**
 * Asks for a reason before a consequential action (cancel, unassign, suspend,
 * reject). The reason is required, capped at what the API takes, and
 * goes to the audit log, so the field says so.
 */
export function ReasonDialog({
  open,
  title,
  description,
  fieldLabel = "Reason",
  placeholder,
  helper = "Saved to the audit log. The people affected may see it.",
  quickReasons = [],
  initialReason = "",
  maxLength = 255,
  confirmLabel,
  danger = false,
  isLoading = false,
  error,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  fieldLabel?: string;
  placeholder?: string;
  helper?: string;
  /** One-tap reasons the operator can start from and then edit. */
  quickReasons?: string[];
  /** A note already typed elsewhere, kept as the starting text. */
  initialReason?: string;
  maxLength?: number;
  confirmLabel: string;
  danger?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  children?: ReactNode;
}) {
  const fieldId = useId();
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setReason(initialReason);
      setTouched(false);
    }
    // Only on opening: later changes must not overwrite what is being typed.
  }, [open]);

  const trimmed = reason.trim();
  const tooShort = trimmed.length < 3;
  const fieldError = touched && tooShort ? "Give a short reason, at least 3 characters." : undefined;

  const submit = () => {
    setTouched(true);
    if (tooShort || isLoading) return;
    onConfirm(trimmed);
  };

  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={isLoading ? () => undefined : onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Go back
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            onClick={submit}
            isLoading={isLoading}
            className={danger ? "border-danger bg-danger text-white hover:border-danger-text hover:bg-danger-text" : undefined}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {children}
        <FormField label={fieldLabel} htmlFor={fieldId} required error={fieldError} helper={helper}>
          <textarea
            id={fieldId}
            className="app-textarea"
            rows={3}
            maxLength={maxLength}
            value={reason}
            placeholder={placeholder}
            aria-required="true"
            aria-invalid={fieldError ? true : undefined}
            onChange={(event) => setReason(event.target.value)}
            onBlur={() => setTouched(true)}
          />
        </FormField>
        <p className="-mt-2 text-right text-[12px] tabular-nums text-textMuted" aria-live="polite">
          {reason.length}/{maxLength}
        </p>
        {quickReasons.length > 0 ? (
          <div>
            <p className="mb-2 text-[13px] text-textMuted">Or start from one of these</p>
            <div className="flex flex-wrap gap-2">
              {quickReasons.map((quick) => (
                <button
                  key={quick}
                  type="button"
                  onClick={() => {
                    setReason(quick);
                    setTouched(false);
                  }}
                  className="min-h-9 rounded-control border border-line bg-surface px-3 text-left text-[13px] text-ink2 transition-colors hover:border-lineStrong hover:bg-surfaceMuted max-sm:min-h-11"
                >
                  {quick}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
      </form>
    </Modal>
  );
}

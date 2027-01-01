import clsx from "clsx";

type StatusBadgeProps = {
  status: string;
  className?: string;
  /** Overrides the wording; the tone still comes from `status`. */
  label?: string;
};

/**
 * Status as a dot and a word, not a coloured pill.
 *
 * BRIEF.md section 4: "7px dot + word. Text stays ink except Failed/Blocked
 * (danger text) and Deleted (muted)."
 *
 * A table of pills reads as a wall of colour where every row competes for
 * attention equally — which is the opposite of what status is for. A dot
 * carries the same information in a tenth of the ink and lets the row's text
 * stay the thing you read, so the eye lands on the few rows that are actually
 * in trouble.
 *
 * The keys below are unchanged, so all 16 call sites keep working: only what
 * a key resolves to has moved, from a pill class to a dot tone.
 */
// One meaning per colour (SPEC amendment 2): green done/healthy, amber
// waiting, red failed/blocked, blue in progress, orange unread, grey closed.
type Tone = "success" | "danger" | "warning" | "info" | "accent" | "neutral";

const toneMap: Record<string, Tone> = {
  active: "success",
  approved: "success",
  delivered: "success",
  paid: "success",
  exchanged: "success",
  visible: "success",
  credit: "success",
  settled: "success",
  eligible: "success",
  not_eligible: "neutral",
  not_dispatched: "neutral",
  rescheduled: "warning",
  held: "danger",
  customer_problem: "danger",
  customer: "neutral",
  // Roles are not states, so they carry no colour.
  vendor: "neutral",
  admin: "neutral",
  super_admin: "neutral",
  pending: "warning",
  pending_payment: "warning",
  requested: "warning",
  awaiting_return: "warning",
  received: "info",
  limit_reached: "warning",
  partially_refunded: "neutral", // money already went back (part of it): closed like "refunded", not waiting
  non_refundable: "neutral", // D25: cancelled booking, terms kept the whole payment
  under_review: "info",
  processing: "info",
  ready: "info",
  out_for_delivery: "info",
  unread: "accent",
  scheduled: "info",
  confirmed: "info",
  blocked: "danger",
  rejected: "danger",
  suspended: "danger",
  cancelled: "danger",
  expired: "neutral",
  failed: "danger",
  // Money returned or paid out is a closed state, not a failure.
  refunded: "neutral",
  debit: "neutral",
  hidden: "neutral",
  disabled: "neutral",
  inactive: "neutral",
  draft: "neutral",
  none: "neutral",
};

const dotClasses: Record<Tone, string> = {
  success: "bg-success",
  danger: "bg-danger",
  warning: "bg-warning",
  info: "bg-info",
  accent: "bg-accent",
  neutral: "bg-neutral",
};

/** Only genuine failure states earn coloured text; everything else stays ink. */
const DANGER_TEXT = new Set(["failed", "blocked", "rejected", "suspended"]);
const MUTED_TEXT = new Set(["deleted", "inactive", "disabled", "none", "draft", "hidden"]);

function toLabel(status: string) {
  const words = status.replace(/_/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function StatusBadge({ status, className, label }: StatusBadgeProps) {
  const tone = toneMap[status] ?? "neutral";

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-2 whitespace-nowrap text-[13px]",
        DANGER_TEXT.has(status)
          ? "text-danger-text"
          : MUTED_TEXT.has(status)
            ? "text-textMuted"
            : "text-textStrong",
        className,
      )}
    >
      <span
        aria-hidden
        className={clsx("size-[7px] shrink-0 rounded-full", dotClasses[tone])}
      />
      {label ?? toLabel(status)}
    </span>
  );
}

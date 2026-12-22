import clsx from "clsx";
import { AlarmClock, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  categorizeNotification,
  formatRelativeShort,
  NOTIFICATION_CATEGORY_LABEL,
  type AlertPriority,
  type AlertTask,
} from "@/components/notifications/alertModel";
import { tomorrowMorning } from "@/components/notifications/alertStorage";
import { highlight } from "@/components/search/searchMatch";
import type { NotificationItem } from "@/types";

export const PRIORITY_DOT: Record<AlertPriority, string> = {
  urgent: "bg-accent",
  attention: "bg-warning",
  info: "bg-ink2", // ordinary work: ink, like the bell badge. Blue means "in progress".
};

export const PRIORITY_LABEL: Record<AlertPriority, string> = {
  urgent: "Urgent",
  attention: "Needs attention",
  info: "For information",
};

function sentence(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function SnoozeMenu({
  onSnooze,
  label,
}: {
  onSnooze: (until: number) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const choose = (until: number) => {
    onSnooze(until);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Snooze: ${label}`}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Snooze"
        className="grid size-8 place-items-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 max-sm:size-10"
      >
        <AlarmClock className="size-4" strokeWidth={1.75} aria-hidden />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-full z-10 mt-1 w-44 rounded-card bg-surface p-1 shadow-overlay"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => choose(Date.now() + 60 * 60 * 1000)}
            className="flex w-full rounded-control px-2.5 py-2 text-left text-[13.5px] text-ink hover:bg-navHover focus-visible:bg-navHover focus-visible:outline-none"
          >
            Snooze for 1 hour
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => choose(tomorrowMorning())}
            className="flex w-full rounded-control px-2.5 py-2 text-left text-[13.5px] text-ink hover:bg-navHover focus-visible:bg-navHover focus-visible:outline-none"
          >
            Until tomorrow, 08:00
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function TaskRow({
  task,
  onOpen,
  onSnooze,
  snoozedUntil,
  onUnsnooze,
}: {
  task: AlertTask;
  onOpen: () => void;
  onSnooze?: (until: number) => void;
  snoozedUntil?: number;
  onUnsnooze?: () => void;
}) {
  const snoozed = Boolean(snoozedUntil);
  return (
    <li className={clsx("flex gap-3 px-4 py-3", snoozed && "opacity-70")}>
      <span
        className={clsx("mt-[7px] size-2 shrink-0 rounded-full", snoozed ? "bg-neutral" : PRIORITY_DOT[task.priority])}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium leading-5 text-ink">
          <span className="sr-only">{PRIORITY_LABEL[task.priority]}: </span>
          {sentence(task.title)}
        </p>
        {snoozed ? (
          <p className="mt-0.5 text-[13px] leading-[18px] text-textMuted">
            Snoozed until{" "}
            {new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(
              snoozedUntil,
            )}
          </p>
        ) : task.detail ? (
          <p
            className={clsx(
              "mt-0.5 text-[13px] leading-[18px]",
              task.priority === "urgent" ? "text-accentHover" : "text-textMuted",
            )}
          >
            {task.detail}
          </p>
        ) : null}
        <div className="mt-2 flex items-center gap-1">
          {snoozed ? (
            <button
              type="button"
              onClick={onUnsnooze}
              className="h-8 rounded-control border border-lineStrong bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-surfaceMuted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 max-sm:h-10"
            >
              Show again now
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpen}
              className={clsx(
                "h-8 rounded-control border px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 max-sm:h-10",
                task.priority === "urgent"
                  ? "border-accent bg-accent text-white hover:border-accentHover hover:bg-accentHover"
                  : "border-lineStrong bg-surface text-ink hover:bg-surfaceMuted",
              )}
            >
              {task.cta}
            </button>
          )}
          {!snoozed && onSnooze ? <SnoozeMenu onSnooze={onSnooze} label={task.title} /> : null}
        </div>
      </div>
      <span className="font-display text-[17px] font-semibold leading-5 text-ink [font-variant-numeric:lining-nums_tabular-nums]">
        {task.count > 999 ? "999+" : task.count.toLocaleString()}
      </span>
    </li>
  );
}

export function NotificationRow({
  item,
  onOpen,
  onMarkRead,
  dense = false,
  showMarkButton = false,
  markLoading = false,
  highlightTokens,
  audience,
}: {
  highlightTokens?: string[];
  /** Who the update concerns, shown on the meta line (falls back to the category). */
  audience?: string;
  item: NotificationItem;
  onOpen: () => void;
  onMarkRead?: () => void;
  dense?: boolean;
  showMarkButton?: boolean;
  markLoading?: boolean;
}) {
  const category = categorizeNotification(item);
  const timeLabel = (
    <time
      dateTime={item.createdAt}
      className="shrink-0 text-[12.5px] tabular-nums text-textMuted"
      title={new Date(item.createdAt).toLocaleString("en-GB")}
    >
      {formatRelativeShort(item.createdAt)}
    </time>
  );
  return (
    <li className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className={clsx(
          "flex w-full gap-3 text-left transition-colors hover:bg-surfaceMuted focus-visible:bg-surfaceMuted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-accent/25",
          dense ? "px-4 py-2.5" : "px-4 py-3 sm:px-5",
          showMarkButton && "pr-32 max-sm:pr-[4.5rem]",
        )}
      >
        <span
          className={clsx("mt-[7px] size-2 shrink-0 rounded-full", item.read ? "bg-transparent" : "bg-accent")}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span
              className={clsx(
                "min-w-0 flex-1 truncate text-[14px] leading-5",
                item.read ? "text-ink2" : "font-semibold text-ink",
              )}
            >
              {!item.read ? <span className="sr-only">Unread: </span> : null}
              {highlightTokens?.length ? highlight(item.title, highlightTokens) : item.title}
            </span>
            {/* With a mark-read control on the right, the time moves to the
                meta line so the two never compete for the same column. */}
            {!showMarkButton ? timeLabel : null}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-[18px] text-textMuted">
            {highlightTokens?.length ? highlight(item.message, highlightTokens) : item.message}
          </span>
          {!dense || audience ? (
            <span className="mt-1 flex flex-wrap items-baseline gap-x-1 text-[12.5px] text-textMuted">
              <span>{audience ?? NOTIFICATION_CATEGORY_LABEL[category]}</span>
              {showMarkButton ? (
                <>
                  <span aria-hidden>·</span>
                  {timeLabel}
                </>
              ) : null}
            </span>
          ) : null}
        </span>
      </button>
      {showMarkButton && onMarkRead ? (
        <div className="absolute right-4 top-3 sm:right-5">
          <button
            type="button"
            onClick={onMarkRead}
            disabled={item.read || markLoading}
            aria-label={item.read ? `${item.title}, read` : `Mark “${item.title}” as read`}
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-lineStrong bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-surfaceMuted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 disabled:border-transparent disabled:bg-transparent disabled:text-textMuted max-sm:size-10 max-sm:justify-center max-sm:px-0"
          >
            {markLoading ? (
              <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
            ) : (
              <Check className="size-3.5" aria-hidden />
            )}
            <span className="max-sm:sr-only">{item.read ? "Read" : "Mark read"}</span>
          </button>
        </div>
      ) : null}
    </li>
  );
}

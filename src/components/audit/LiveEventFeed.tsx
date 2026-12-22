import { useCallback, useEffect, useState } from "react";

import { listEventLogs, mapEventLog, type SystemEventLog } from "@/api/auditApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useAdminRealtime } from "@/hooks/useAdminRealtime";
import {
  humanizeActorId,
  humanizeActorLabel,
  humanizeActorPhrase,
  humanizeAuditAction,
} from "@/utils/auditEvents";
import { formatDateTime } from "@/utils/format";

const MAX_LIVE_EVENTS = 25;

function summarizeEvent(event: SystemEventLog) {
  const actorId = humanizeActorId(event.actorId);
  const actor = actorId ? `${humanizeActorPhrase(event.actorType)} (${actorId})` : humanizeActorPhrase(event.actorType);
  const target =
    event.entityType && event.entityId
      ? ` on ${humanizeActorLabel(event.entityType).toLowerCase()} ${event.entityId.slice(0, 8)}`
      : "";
  return `${actor}${target}`;
}

type LiveEventFeedProps = {
  compact?: boolean;
};

export function LiveEventFeed({ compact = false }: LiveEventFeedProps) {
  const { token } = useAdminAuth();
  const { canAccess } = useAdminPermissions();
  const { subscribe, connectionState } = useAdminRealtime();
  const [events, setEvents] = useState<SystemEventLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadInitial = useCallback(async () => {
    if (!token || !canAccess("audit_log")) {
      setIsLoading(false);
      return;
    }

    try {
      const response = await listEventLogs(token, { limit: MAX_LIVE_EVENTS });
      setEvents(response.items);
    } finally {
      setIsLoading(false);
    }
  }, [canAccess, token]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!canAccess("audit_log")) return;

    return subscribe("admin.event_log.created", (envelope) => {
      const payload = envelope.payload as Record<string, unknown> | undefined;
      if (!payload || typeof payload.id !== "string") return;

      const mapped = mapEventLog(payload as Parameters<typeof mapEventLog>[0]);
      setEvents((current) => {
        const next = [mapped, ...current.filter((item) => item.id !== mapped.id)];
        return next.slice(0, MAX_LIVE_EVENTS);
      });
    });
  }, [canAccess, subscribe]);

  if (!canAccess("audit_log")) {
    return (
      <p className="rounded-card border border-line px-3 py-6 text-center text-xs text-textMuted">
        Audit log access is not enabled for your admin role.
      </p>
    );
  }

  if (isLoading) {
    return <p className="text-xs text-textMuted">Loading live activity…</p>;
  }

  if (events.length === 0) {
    return (
      <p className="rounded-card border border-line px-3 py-6 text-center text-xs text-textMuted">
        No audit events yet. Actions across the platform will stream here in real time.
      </p>
    );
  }

  // Consecutive identical events (same action, actor and target) collapse
  // into one row with a count, so a burst of the same failure reads as one
  // line instead of twenty.
  const groups: Array<{ first: SystemEventLog; last: SystemEventLog; count: number }> = [];
  for (const event of events) {
    const previous = groups[groups.length - 1];
    const sameAsPrevious =
      previous &&
      humanizeAuditAction(previous.first.action, previous.first.eventType) ===
        humanizeAuditAction(event.action, event.eventType) &&
      summarizeEvent(previous.first) === summarizeEvent(event);
    if (sameAsPrevious) {
      previous.count += 1;
      previous.last = event;
    } else {
      groups.push({ first: event, last: event, count: 1 });
    }
  }
  const timeOnly = (value: string) =>
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
  const isLive = connectionState === "connected";

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-[12.5px] text-textMuted">
        <span className={`size-1.5 rounded-full ${isLive ? "bg-success" : "bg-neutral"}`} aria-hidden />
        {isLive ? "Live" : "Offline"}, last {events.length} events
      </p>
      <ul
        className={`divide-y divide-lineSoft overflow-y-auto overscroll-contain rounded-card border border-line ${
          compact ? "max-h-[240px]" : "max-h-[420px]"
        }`}
      >
        {groups.map(({ first, last, count }) => (
          <li key={first.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[13.5px] text-ink">
                {humanizeAuditAction(first.action, first.eventType)}
                {count > 1 ? (
                  <span className="ml-1.5 text-[12.5px] tabular-nums text-textMuted">{count} times</span>
                ) : null}
              </p>
              <p className="mt-0.5 line-clamp-2 text-[12.5px] text-textMuted">
                {summarizeEvent(first)}, {humanizeActorLabel(first.actorType).toLowerCase()}
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap text-[12.5px] tabular-nums text-textMuted" title={formatDateTime(first.createdAt)}>
              {count > 1 ? `${timeOnly(last.createdAt)}–${timeOnly(first.createdAt)}` : formatDateTime(first.createdAt)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

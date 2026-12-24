import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { getEventLogStats, listEventLogs, type EventLogStats, type SystemEventLog } from "@/api/auditApi";
import { InfiniteScrollSentinel } from "@/components/admin/InfiniteScrollSentinel";
import { LiveEventFeed } from "@/components/audit/LiveEventFeed";
import { DataTable } from "@/components/tables/DataTable";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePaginatedAdminList } from "@/hooks/usePaginatedAdminList";
import type { AdminListParams } from "@/types/pagination";
import { humanizeActorId, humanizeActorLabel, humanizeAuditAction } from "@/utils/auditEvents";
import { formatDateTime } from "@/utils/format";

export function AuditLogPage() {
  const { token } = useAdminAuth();
  const { canAccess } = useAdminPermissions();
  const [stats, setStats] = useState<EventLogStats | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actorType, setActorType] = useState("");
  const [eventType, setEventType] = useState("");
  const allowed = canAccess("audit_log");

  // Typing should not fire a request per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadPage = useCallback(
    async (authToken: string, params: AdminListParams) => {
      const logs = await listEventLogs(authToken, {
        search: debouncedSearch || undefined,
        actorType: actorType || undefined,
        eventType: eventType || undefined,
        limit: params.limit,
        offset: params.offset,
      });
      return { items: logs.items, has_more: logs.hasMore };
    },
    [actorType, debouncedSearch, eventType],
  );

  // Changing a filter starts again from the newest events; older ones load
  // automatically as the table scrolls.
  const {
    items: events,
    isLoading,
    isLoadingPage,
    hasMore,
    error,
    loadMore,
    refresh,
  } = usePaginatedAdminList<SystemEventLog>({
    loadPage,
    getId: (row) => row.id,
    pageSize: 50,
    enabled: Boolean(token) && allowed,
    resetKey: JSON.stringify([debouncedSearch, actorType, eventType]),
  });

  const loadStats = useCallback(async () => {
    if (!token || !allowed) return;
    try {
      setStats(await getEventLogStats(token));
    } catch {
      // The counters are a summary; the explorer still works without them.
    }
  }, [allowed, token]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const loadData = () => {
    void refresh();
    void loadStats();
  };

  if (!canAccess("audit_log")) {
    return (
      <ErrorState
        title="Access restricted"
        description="Your admin role does not include audit log access."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">Audit log</h1>
        <p className="mt-1 text-sm text-textMuted">
          Searchable trace of user, admin, and system events across ODOS.
        </p>
      </div>

      {stats ? (
        <div className="kpi-strip">
          <StatCard label="Events (24h)" value={String(stats.last24h)} icon={ShieldCheck} />
          <StatCard label="Admin actions (24h)" value={String(stats.adminActions24h)} icon={ShieldCheck} />
          <StatCard label="Auth failures (24h)" value={String(stats.authFailures24h)} icon={ShieldAlert} tone="warning" />
          <StatCard label="Rate limits (24h)" value={String(stats.rateLimits24h)} icon={ShieldAlert} tone="warning" />
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <SectionCard
        title="Audit explorer"
        description="Filter by actor, event type, or free-text search"
        action={
          <Button variant="ghost" onClick={() => loadData()}>
            Refresh
          </Button>
        }
      >
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search action, entity, event type"
            className="app-input"
          />
          <select
            value={actorType}
            onChange={(event) => setActorType(event.target.value)}
            className="app-select"
          >
            <option value="">All actors</option>
            <option value="user">User</option>
            <option value="admin">Admin</option>
            <option value="system">System</option>
            <option value="anonymous">Anonymous</option>
          </select>
          <select
            value={eventType}
            onChange={(event) => setEventType(event.target.value)}
            className="app-select"
          >
            <option value="">All event types</option>
            <option value="user.login">User login</option>
            <option value="user.signup">User signup</option>
            <option value="admin.product_mutation">Admin product</option>
            <option value="admin.order_mutation">Admin order</option>
            <option value="system.auth_failure">Auth failure</option>
            <option value="system.rate_limit_triggered">Rate limit</option>
          </select>
        </div>

        {error ? (
          <ErrorState description={error} onRetry={() => loadData()} />
        ) : isLoading ? (
          <p className="text-sm text-textMuted">Loading audit events…</p>
        ) : (
          <>
            <DataTable
              columns={[
                {
                  key: "when",
                  header: "When",
                  render: (row) => <span className="whitespace-nowrap tabular-nums text-textMuted">{formatDateTime(row.createdAt)}</span>,
                },
                {
                  key: "event",
                  header: "What happened",
                  render: (row) => (
                    <p className="text-ink">
                      {humanizeAuditAction(row.action, row.eventType)}
                    </p>
                  ),
                },
                {
                  key: "actor",
                  header: "Who",
                  render: (row) => (
                    <div>
                      <p>{humanizeActorLabel(row.actorType)}</p>
                      <p className="text-xs text-textMuted">{humanizeActorId(row.actorId) ?? "—"}</p>
                    </div>
                  ),
                },
                {
                  key: "entity",
                  header: "On",
                  render: (row) =>
                    row.entityType
                      ? `${humanizeActorLabel(row.entityType)}${row.entityId ? `, ${row.entityId.slice(0, 8)}` : ""}`
                      : "—",
                },
              ]}
              data={events}
              keyExtractor={(row) => row.id}
            />
            {events.length > 0 ? (
              <div className="-mx-4 -mb-4 mt-3">
                <InfiniteScrollSentinel
                  hasMore={hasMore}
                  isLoadingMore={isLoadingPage}
                  onLoadMore={loadMore}
                  summary={`${events.length.toLocaleString()} event${events.length === 1 ? "" : "s"}, newest first`}
                  endLabel="No older events"
                />
              </div>
            ) : null}
          </>
        )}
      </SectionCard>

      <div className="xl:sticky xl:top-[72px]">
        <SectionCard compact title="Live activity" description="Streams in as it happens. Repeats are grouped.">
          <LiveEventFeed />
        </SectionCard>
      </div>
      </div>
    </div>
  );
}

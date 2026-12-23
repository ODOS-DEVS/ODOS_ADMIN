import { Bell, BellRing, Filter } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getNotificationsPage, markNotificationRead } from "@/api/notificationsApi";
import { AdminFullHeader } from "@/components/admin/AdminShell";
import { DirectoryFooter } from "@/components/directory/DirectoryFooter";
import { MetricStat } from "@/components/directory/MetricStat";
import { categorizeNotification, routeForNotification } from "@/components/notifications/alertModel";
import { NotificationFeed, type FeedFilter } from "@/components/notifications/NotificationFeed";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useOptionalAlertCenter } from "@/hooks/alertCenterContext";
import { useInfiniteAdminList } from "@/hooks/useInfiniteAdminList";
import { useToast } from "@/hooks/useToast";
import type { NotificationItem } from "@/types";

export function FullNotificationsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const alertCenter = useOptionalAlertCenter();
  const {
    items: notifications,
    isLoading,
    page,
    pageSize,
    isLoadingPage,
    hasMore,
    error,
    goToPage,
    refresh,
    replaceItem,
  } = useInfiniteAdminList({
    loadPage: getNotificationsPage,
    getId: (notification) => notification.id,
  });
  const [typeFilter, setTypeFilter] = useState<FeedFilter>("all");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const matchingCount = useMemo(
    () =>
      notifications.filter((notification) =>
        typeFilter === "all"
          ? true
          : typeFilter === "unread"
            ? !notification.read
            : categorizeNotification(notification) === typeFilter,
      ).length,
    [notifications, typeFilter],
  );

  async function handleMarkRead(notification: NotificationItem, quiet = false) {
    if (!token || notification.read) return;
    setActionLoadingId(notification.id);
    try {
      await markNotificationRead(token, notification.id);
      replaceItem({ ...notification, read: true });
      alertCenter?.noteRead([notification.id]);
      if (!quiet) {
        showToast({
          title: "Notification marked as read",
          description: notification.title,
          tone: "success",
        });
      }
    } catch (actionError) {
      showToast({
        title: "Could not mark that as read",
        description: actionError instanceof Error ? actionError.message : "Check your connection and try again.",
        tone: "error",
      });
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleMarkAll(unread: NotificationItem[]) {
    if (!token || unread.length === 0) return;
    setMarkingAll(true);
    // No bulk endpoint: mark each one, four at a time, and show it at once.
    unread.forEach((item) => replaceItem({ ...item, read: true }));
    alertCenter?.noteRead(unread.map((item) => item.id));
    const queue = [...unread];
    const failed: NotificationItem[] = [];
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (queue.length) {
          const next = queue.shift()!;
          try {
            await markNotificationRead(token, next.id);
          } catch {
            failed.push(next);
          }
        }
      }),
    );
    failed.forEach((item) => replaceItem({ ...item, read: false }));
    setMarkingAll(false);
    showToast(
      failed.length
        ? {
            title: `${failed.length} could not be marked as read`,
            description: "They are still unread. Try again in a moment.",
            tone: "error",
          }
        : { title: `Marked ${unread.length} as read`, tone: "success" },
    );
  }

  function handleOpen(notification: NotificationItem) {
    void handleMarkRead(notification, true);
    const route = routeForNotification(notification);
    if (route) navigate(route);
  }

  const unread = notifications.filter((item) => !item.read).length;

  return (
    <div className="space-y-4">
      <AdminFullHeader
        eyebrow="Notifications"
        title="Notifications"
        description="Every event raised across the platform, newest first. Open one to go to what it is about."
        backRoute="/notifications"
        onRefresh={() => void refresh()}
        refreshing={isLoading}
      />

      <div className="kpi-strip">
        <MetricStat label="On this page" value={notifications.length.toLocaleString()} icon={Bell} caption="Loaded notifications" />
        <MetricStat label="Unread" value={unread.toLocaleString()} icon={BellRing} tone="info" caption="Not yet opened by you" />
        <MetricStat label="Matching filter" value={matchingCount.toLocaleString()} icon={Filter} caption="Shown below" />
      </div>

      <NotificationFeed
        title="Activity feed"
        items={notifications}
        isLoading={isLoading}
        error={error}
        onRetry={() => void refresh()}
        onOpen={handleOpen}
        onMarkRead={(item) => void handleMarkRead(item)}
        onMarkAll={(items) => void handleMarkAll(items)}
        markLoadingId={actionLoadingId}
        markingAll={markingAll}
        filter={typeFilter}
        onFilterChange={setTypeFilter}
        footer={
          <DirectoryFooter
            page={page}
            pageSize={pageSize}
            onPageChange={goToPage}
            hasMore={hasMore}
            isLoading={isLoadingPage}
            loadedLabel={`per page, ${notifications.length} loaded`}
          />
        }
      />
    </div>
  );
}

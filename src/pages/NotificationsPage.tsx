import { Bell, Hash, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getNotifications, markNotificationRead } from "@/api/notificationsApi";
import { BriefSectionPage } from "@/components/admin/BriefSectionPage";
import { routeForNotification } from "@/components/notifications/alertModel";
import { NotificationFeed } from "@/components/notifications/NotificationFeed";
import { StatCard } from "@/components/ui/StatCard";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useOptionalAlertCenter } from "@/hooks/alertCenterContext";
import { useToast } from "@/hooks/useToast";
import type { NotificationItem } from "@/types";
import { ADMIN_BRIEF_SECTIONS } from "@/utils/adminSections";
import { buildNotificationSnapshot } from "@/utils/sectionMetrics";

function NotificationsOverview({ initial }: { initial: NotificationItem[] }) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const alertCenter = useOptionalAlertCenter();
  const [items, setItems] = useState(initial);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => setItems(initial), [initial]);

  const s = buildNotificationSnapshot(items);

  const setRead = (ids: string[], read: boolean) => {
    const set = new Set(ids);
    setItems((current) => current.map((item) => (set.has(item.id) ? { ...item, read } : item)));
    if (read) alertCenter?.noteRead(ids);
  };

  async function markOne(item: NotificationItem) {
    if (!token || item.read) return;
    setMarkingId(item.id);
    setRead([item.id], true);
    try {
      await markNotificationRead(token, item.id);
    } catch (error) {
      setRead([item.id], false);
      showToast({
        title: "Could not mark that as read",
        description: error instanceof Error ? error.message : "Check your connection and try again.",
        tone: "error",
      });
    } finally {
      setMarkingId(null);
    }
  }

  async function markAll(unread: NotificationItem[]) {
    if (!token || unread.length === 0) return;
    setMarkingAll(true);
    setRead(unread.map((item) => item.id), true);
    const queue = [...unread];
    const failed: string[] = [];
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, async () => {
        while (queue.length) {
          const next = queue.shift()!;
          try {
            await markNotificationRead(token, next.id);
          } catch {
            failed.push(next.id);
          }
        }
      }),
    );
    if (failed.length) {
      setRead(failed, false);
      showToast({
        title: `${failed.length} could not be marked as read`,
        description: "They are still unread. Try again in a moment.",
        tone: "error",
      });
    }
    setMarkingAll(false);
  }

  return (
    <>
      <div className="kpi-strip">
        <StatCard label="Notifications" value={String(s.total)} icon={Bell} animationDelay={60} />
        <StatCard label="Unread" value={String(s.unread)} icon={Mail} tone="warning" animationDelay={110} />
        <StatCard label="Types" value={String(Object.keys(s.byType).length)} icon={Hash} animationDelay={160} />
      </div>
      <NotificationFeed
        title="All notifications"
        items={items}
        isLoading={false}
        onOpen={(item) => {
          void markOne(item);
          const route = routeForNotification(item);
          if (route) navigate(route);
        }}
        onMarkRead={(item) => void markOne(item)}
        onMarkAll={(unread) => void markAll(unread)}
        markLoadingId={markingId}
        markingAll={markingAll}
      />
    </>
  );
}

export function NotificationsPage() {
  return (
    <BriefSectionPage
      config={ADMIN_BRIEF_SECTIONS.notifications}
      load={getNotifications}
      getMeta={(n) => `${buildNotificationSnapshot(n).unread} unread`}
    >
      {(notifications) => <NotificationsOverview initial={notifications} />}
    </BriefSectionPage>
  );
}

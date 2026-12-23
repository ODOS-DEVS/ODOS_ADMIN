import { createContext, useContext } from "react";

import type { AlertTask, AlertTaskKey } from "@/components/notifications/alertModel";
import type { AlertPrefs } from "@/components/notifications/alertStorage";
import type { DashboardStats, NotificationItem } from "@/types";

/**
 * Context object and hooks for the alert centre, kept apart from the provider
 * (useAlertCenter.tsx) so editing the provider never replaces this object.
 */
export type PanelTab = "todo" | "updates" | "all";
export type LoadState = "idle" | "loading" | "ready" | "error" | "forbidden";

export type AlertCenterValue = {
  stats: DashboardStats | null;
  /** Every task, urgent first, with snoozed ones flagged. */
  tasks: Array<AlertTask & { snoozedUntil?: number }>;
  openTasks: AlertTask[];
  urgentTasks: AlertTask[];
  /** Urgent tasks still shown in the banner today. */
  bannerTasks: AlertTask[];
  notifications: NotificationItem[];
  /** The notifications the bell shows: see isAdminFacingUpdate. */
  bellUpdates: NotificationItem[];
  notificationsState: LoadState;
  notificationsHasMore: boolean;
  unreadCount: number;
  /** True when every loaded notification is unread and more exist. */
  unreadCapped: boolean;
  /** Items waiting across every open (not snoozed) task. */
  taskCount: number;
  /** What the bell and the tab title show: open work only. Unread updates
   *  are a dot on the bell and a count on the Updates tab, never added in —
   *  most of the feed is copies of messages sent to shoppers and vendors. */
  badgeCount: number;
  lastUpdatedAt: number | null;
  isRefreshing: boolean;
  refresh: () => Promise<void>;
  markRead: (item: NotificationItem) => Promise<void>;
  markAllRead: (items?: NotificationItem[]) => Promise<void>;
  /** Lets the notifications page reflect a read it made itself. */
  noteRead: (ids: string[]) => void;
  prefs: AlertPrefs;
  setPrefs: (next: AlertPrefs) => void;
  snooze: (key: AlertTaskKey, until: number) => void;
  unsnooze: (key: AlertTaskKey) => void;
  dismissBanner: (key: AlertTaskKey) => void;
  panelOpen: boolean;
  panelTab: PanelTab;
  openPanel: (tab?: PanelTab) => void;
  closePanel: () => void;
};

export const AlertCenterContext = createContext<AlertCenterValue | undefined>(undefined);

export function useAlertCenter() {
  const context = useContext(AlertCenterContext);
  if (!context) throw new Error("useAlertCenter must be used within AlertCenterProvider");
  return context;
}

/** For pages that may render outside the shell (returns null there). */
export function useOptionalAlertCenter() {
  return useContext(AlertCenterContext) ?? null;
}

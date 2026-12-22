import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "@/api/client";
import { getDashboardOverview } from "@/api/dashboardApi";
import { getNotificationsPage, markNotificationRead } from "@/api/notificationsApi";
import { getOrdersPage, getReturnRequestsPage } from "@/api/ordersApi";
import { getVendorWithdrawalRequestsPage } from "@/api/payoutsApi";
import { getProductsPage } from "@/api/productsApi";
import { getSupportChatThreads } from "@/api/chatApi";
import { getVendorApplicationsPage } from "@/api/vendorApplicationsApi";
import {
  deriveTasks,
  isAdminFacingUpdate,
  SPIKE_MIN_DELTA,
  SPIKE_MIN_RATIO,
  type AlertTask,
  type AlertTaskKey,
  type QueueScan,
  type QueueScans,
} from "@/components/notifications/alertModel";
import {
  playAlertTone,
  readAlertPrefs,
  readBannerDismissals,
  readSnoozes,
  todayKey,
  writeAlertPrefs,
  writeBannerDismissals,
  writeSnoozes,
  type AlertPrefs,
  type BannerDismissals,
  type SnoozeMap,
} from "@/components/notifications/alertStorage";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useAdminRealtime } from "@/hooks/useAdminRealtime";
import { useToast } from "@/hooks/useToast";
import type { DashboardStats, NotificationItem } from "@/types";
import type { AdminPage } from "@/types/pagination";
import { getStoredAdminPreferences } from "@/utils/adminPreferences";
import { resolvePageTitle } from "@/utils/pageTitles";

const POLL_MS = 60_000;
/** Ages are re-read at most this often unless a count changes. */
const RESCAN_MS = 5 * 60_000;
const SPIKE_TTL_MS = 30 * 60_000;
const NOTIFICATION_PAGE = 50;
/** Rows scanned per queue for ages: 3 pages of 100, newest first. */
const SCAN_PAGES = 3;
const SCAN_PAGE_SIZE = 100;

export type PanelTab = "todo" | "updates" | "all";
type LoadState = "idle" | "loading" | "ready" | "error" | "forbidden";

type AlertCenterValue = {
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

const AlertCenterContext = createContext<AlertCenterValue | undefined>(undefined);

async function scanQueue<T>(
  fetchPage: (offset: number, limit: number) => Promise<AdminPage<T>>,
  options: {
    expected: number;
    isOpen: (item: T) => boolean;
    isSubset?: (item: T) => boolean;
    dateOf: (item: T) => string | null | undefined;
    amountOf?: (item: T) => number;
  },
): Promise<QueueScan> {
  let offset = 0;
  let matched = 0;
  let subsetCount = 0;
  let amountTotal = 0;
  let oldestAt: string | null = null;
  let subsetOldestAt: string | null = null;
  const subsetDates: string[] = [];
  let exhausted = false;
  const older = (a: string | null, b: string | null | undefined) =>
    !b ? a : !a || new Date(b).getTime() < new Date(a).getTime() ? b : a;

  for (let pageIndex = 0; pageIndex < SCAN_PAGES; pageIndex += 1) {
    const page = await fetchPage(offset, SCAN_PAGE_SIZE);
    for (const item of page.items) {
      if (!options.isOpen(item)) continue;
      matched += 1;
      oldestAt = older(oldestAt, options.dateOf(item));
      if (options.amountOf) amountTotal += options.amountOf(item) || 0;
      if (options.isSubset?.(item)) {
        subsetCount += 1;
        const at = options.dateOf(item);
        if (at) subsetDates.push(at);
        subsetOldestAt = older(subsetOldestAt, options.dateOf(item));
      }
    }
    offset += page.items.length;
    if (!page.has_more || page.items.length === 0) {
      exhausted = true;
      break;
    }
    if (matched >= options.expected) break;
  }

  return {
    matched,
    complete: exhausted || matched >= options.expected,
    oldestAt,
    subsetCount: options.isSubset ? subsetCount : undefined,
    subsetOldestAt: options.isSubset ? subsetOldestAt : undefined,
    subsetDates: options.isSubset ? subsetDates : undefined,
    amountTotal: options.amountOf ? amountTotal : undefined,
  };
}

const QUEUE_COUNT: Record<AlertTaskKey, (stats: DashboardStats) => number> = {
  orders: (s) => s.pendingOrders,
  payouts: (s) => s.pendingWithdrawals,
  vendorApplications: (s) => s.pendingVendorApplications,
  products: (s) => s.pendingProducts,
  returns: (s) => s.openReturnRequests,
  support: (s) => s.supportWaitingOnAdmin,
  lowStock: (s) => s.lowStockProducts,
};

const QUEUE_FEATURE: Record<AlertTaskKey, string> = {
  orders: "orders",
  payouts: "payouts",
  vendorApplications: "vendors",
  products: "products",
  returns: "returns",
  support: "support",
  lowStock: "products",
};

function sentenceCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function AlertCenterProvider({ children }: { children: ReactNode }) {
  const { token } = useAdminAuth();
  const { canAccess, isLoadingPermissions } = useAdminPermissions();
  const { subscribe } = useAdminRealtime();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [scans, setScans] = useState<QueueScans>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsHasMore, setNotificationsHasMore] = useState(false);
  const [notificationsState, setNotificationsState] = useState<LoadState>("idle");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [prefs, setPrefsState] = useState<AlertPrefs>(() => readAlertPrefs());
  const [snoozes, setSnoozes] = useState<SnoozeMap>(() => readSnoozes());
  const [bannerDismissals, setBannerDismissals] = useState<BannerDismissals>(() => readBannerDismissals());
  const [spikes, setSpikes] = useState<Partial<Record<AlertTaskKey, { from: number; until: number }>>>({});
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>("todo");
  const [now, setNow] = useState(() => Date.now());

  const canAccessRef = useRef(canAccess);
  canAccessRef.current = canAccess;
  const statsRef = useRef<DashboardStats | null>(null);
  const scanMetaRef = useRef<Partial<Record<AlertTaskKey, { at: number; count: number }>>>({});
  const inFlightRef = useRef(false);

  /* ---------- loading ---------- */

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    if (!canAccessRef.current("notifications")) {
      setNotificationsState("forbidden");
      setNotifications([]);
      return;
    }
    setNotificationsState((state) => (state === "ready" ? state : "loading"));
    try {
      const page = await getNotificationsPage(token, { limit: NOTIFICATION_PAGE });
      setNotifications(page.items);
      setNotificationsHasMore(page.has_more);
      setNotificationsState("ready");
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.status === 401)) {
        setNotificationsState("forbidden");
        setNotifications([]);
      } else {
        setNotificationsState((state) => (state === "ready" ? state : "error"));
      }
    }
  }, [token]);

  const runScans = useCallback(
    async (nextStats: DashboardStats, force: boolean) => {
      if (!token) return;
      const stamp = Date.now();
      const jobs: Array<Promise<[AlertTaskKey, QueueScan | null]>> = [];
      const due = (key: AlertTaskKey) => {
        const count = QUEUE_COUNT[key](nextStats);
        if (count <= 0 || !canAccessRef.current(QUEUE_FEATURE[key])) return false;
        const meta = scanMetaRef.current[key];
        if (!force && meta && meta.count === count && stamp - meta.at < RESCAN_MS) return false;
        scanMetaRef.current[key] = { at: stamp, count };
        return true;
      };
      const wrap = (key: AlertTaskKey, job: () => Promise<QueueScan>) =>
        jobs.push(job().then((scan) => [key, scan] as [AlertTaskKey, QueueScan], () => [key, null]));

      if (due("orders")) {
        wrap("orders", () =>
          scanQueue((offset, limit) => getOrdersPage(token, { offset, limit }), {
            expected: nextStats.pendingOrders,
            isOpen: (o) => ["pending", "confirmed", "processing", "ready"].includes(o.status),
            isSubset: (o) => o.status === "pending",
            dateOf: (o) => o.createdAt,
          }),
        );
      }
      if (due("payouts")) {
        wrap("payouts", () =>
          scanQueue((offset, limit) => getVendorWithdrawalRequestsPage(token, { offset, limit }), {
            expected: nextStats.pendingWithdrawals,
            isOpen: (r) => r.status === "pending" || r.status === "approved",
            isSubset: (r) => r.status === "pending",
            dateOf: (r) => r.createdAt,
            amountOf: (r) => r.amount,
          }),
        );
      }
      if (due("returns")) {
        wrap("returns", () =>
          scanQueue((offset, limit) => getReturnRequestsPage(token, { offset, limit }), {
            expected: nextStats.openReturnRequests,
            isOpen: (r) => ["requested", "under_review", "approved"].includes(r.status),
            isSubset: (r) => r.status === "requested" || r.status === "under_review",
            dateOf: (r) => r.createdAt,
          }),
        );
      }
      if (due("vendorApplications")) {
        wrap("vendorApplications", () =>
          scanQueue((offset, limit) => getVendorApplicationsPage(token, { offset, limit }), {
            expected: nextStats.pendingVendorApplications,
            isOpen: (a) => a.status === "pending" || a.status === "under_review",
            dateOf: (a) => a.submittedAt || a.createdAt,
          }),
        );
      }
      if (due("products")) {
        wrap("products", () =>
          scanQueue((offset, limit) => getProductsPage(token, { offset, limit }), {
            expected: nextStats.pendingProducts,
            isOpen: (p) => p.status === "pending",
            dateOf: (p) => p.createdAt,
          }),
        );
      }
      if (due("support")) {
        // Support threads come back whole, so this wait is exact. The wait is
        // measured from the last message, which is the customer's when the
        // thread is waiting on an admin.
        wrap("support", async () => {
          const threads = await getSupportChatThreads(token);
          const waiting = threads.filter((t) => t.supportStatus === "waiting_on_admin");
          let oldest: string | null = null;
          for (const t of waiting) {
            const at = t.lastMessageAt ?? t.updatedAt;
            if (at && (!oldest || new Date(at) < new Date(oldest))) oldest = at;
          }
          const dates = waiting.map((t) => t.lastMessageAt ?? t.updatedAt).filter(Boolean) as string[];
          return {
            matched: waiting.length,
            complete: true,
            oldestAt: oldest,
            subsetCount: waiting.length,
            subsetDates: dates,
          };
        });
      }

      if (jobs.length === 0) return;
      const results = await Promise.all(jobs);
      setScans((current) => {
        const next = { ...current };
        for (const [key, scan] of results) if (scan) next[key] = scan;
        return next;
      });
    },
    [token],
  );

  const refresh = useCallback(async () => {
    if (!token || inFlightRef.current) return;
    inFlightRef.current = true;
    setIsRefreshing(true);
    try {
      const [overview] = await Promise.allSettled([getDashboardOverview(token), loadNotifications()]);
      if (overview.status === "fulfilled") {
        const nextStats = overview.value.stats;
        const previous = statsRef.current;
        if (previous) {
          const stamp = Date.now();
          const jumped: Partial<Record<AlertTaskKey, { from: number; until: number }>> = {};
          (Object.keys(QUEUE_COUNT) as AlertTaskKey[]).forEach((key) => {
            if (key === "lowStock") return;
            const before = QUEUE_COUNT[key](previous);
            const after = QUEUE_COUNT[key](nextStats);
            const delta = after - before;
            if (delta >= SPIKE_MIN_DELTA && delta >= before * SPIKE_MIN_RATIO) {
              jumped[key] = { from: before, until: stamp + SPIKE_TTL_MS };
            }
          });
          if (Object.keys(jumped).length > 0) setSpikes((current) => ({ ...current, ...jumped }));
        }
        statsRef.current = nextStats;
        setStats(nextStats);
        setLastUpdatedAt(Date.now());
        await runScans(nextStats, false);
      }
    } finally {
      inFlightRef.current = false;
      setIsRefreshing(false);
      setNow(Date.now());
    }
  }, [loadNotifications, runScans, token]);

  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  // Poll every minute; wait for permissions so gated queues are not fetched
  // by roles that cannot see them.
  useEffect(() => {
    if (!token || isLoadingPermissions) return;
    void refreshRef.current();
    const id = window.setInterval(() => void refreshRef.current(), POLL_MS);
    return () => window.clearInterval(id);
  }, [token, isLoadingPermissions]);

  // Realtime: any event for this admin may change a queue, so refresh soon
  // after, coalescing bursts into one request.
  useEffect(() => {
    let timer: number | null = null;
    let lastRun = 0;
    const unsubscribe = subscribe("*", (event) => {
      if (event.type === "connection.ready") return;
      if (timer) return;
      const wait = Math.max(1500, 10_000 - (Date.now() - lastRun));
      timer = window.setTimeout(() => {
        timer = null;
        lastRun = Date.now();
        void refreshRef.current();
      }, wait);
    });
    return () => {
      unsubscribe();
      if (timer) window.clearTimeout(timer);
    };
  }, [subscribe]);

  /* ---------- derived ---------- */

  const activeSpikes = useMemo(() => {
    const result: Partial<Record<AlertTaskKey, { from: number }>> = {};
    (Object.keys(spikes) as AlertTaskKey[]).forEach((key) => {
      const spike = spikes[key];
      if (spike && spike.until > now) result[key] = { from: spike.from };
    });
    return result;
  }, [now, spikes]);

  const allTasks = useMemo(() => {
    if (!stats) return [];
    const adminPrefs = getStoredAdminPreferences();
    return deriveTasks({
      stats,
      scans,
      canAccess,
      prefs: { orderAlerts: adminPrefs.orderAlerts, vendorAlerts: adminPrefs.vendorAlerts },
      spikes: activeSpikes,
      now,
    });
  }, [activeSpikes, canAccess, now, scans, stats]);

  const tasks = useMemo(
    () =>
      allTasks.map((task) =>
        snoozes[task.key] && snoozes[task.key] > now ? { ...task, snoozedUntil: snoozes[task.key] } : task,
      ),
    [allTasks, now, snoozes],
  );
  const openTasks = useMemo(() => tasks.filter((task) => !("snoozedUntil" in task && task.snoozedUntil)), [tasks]);
  const urgentTasks = useMemo(() => openTasks.filter((task) => task.priority === "urgent"), [openTasks]);
  const bannerTasks = useMemo(
    () => urgentTasks.filter((task) => bannerDismissals[task.key] !== todayKey()),
    [bannerDismissals, urgentTasks],
  );

  const bellUpdates = useMemo(() => notifications.filter(isAdminFacingUpdate), [notifications]);
  // Unread counts only what the bell shows.
  const unreadCount = useMemo(() => bellUpdates.filter((item) => !item.read).length, [bellUpdates]);
  const unreadCapped = notificationsHasMore && unreadCount === bellUpdates.length && unreadCount > 0;
  const taskCount = useMemo(() => openTasks.reduce((sum, task) => sum + task.count, 0), [openTasks]);
  const badgeCount = taskCount;

  /* ---------- arrivals: toasts, sound, desktop ---------- */

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const previousCountsRef = useRef<Partial<Record<AlertTaskKey, number>> | null>(null);
  const urgentSeenRef = useRef<Set<string>>(new Set());
  const seenNotificationIdsRef = useRef<Set<string> | null>(null);
  const mountedAtRef = useRef(Date.now());

  const ring = useCallback((title: string, body: string, urgent: boolean, route?: string) => {
    const current = prefsRef.current;
    if (current.onlyUrgent && !urgent) return;
    if (current.sound) playAlertTone(urgent);
    if (
      current.desktop &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted" &&
      document.visibilityState !== "visible"
    ) {
      try {
        const note = new Notification(title, { body, tag: `odos-admin-${title}` });
        note.onclick = () => {
          window.focus();
          if (route) navigate(route);
          note.close();
        };
      } catch {
        // Some browsers only allow notifications from a service worker.
      }
    }
  }, [navigate]);

  useEffect(() => {
    if (!stats) return;
    const previous = previousCountsRef.current;
    const counts: Partial<Record<AlertTaskKey, number>> = {};
    allTasks.forEach((task) => {
      counts[task.key] = task.count;
    });
    previousCountsRef.current = counts;
    if (!previous) {
      allTasks.filter((t) => t.priority === "urgent").forEach((t) => urgentSeenRef.current.add(`${t.key}:${todayKey()}`));
      return;
    }

    const arrivals = allTasks
      .filter((task) => !snoozes[task.key] || snoozes[task.key] <= Date.now())
      .map((task) => ({ task, added: task.count - (previous[task.key] ?? 0) }))
      .filter(({ added, task }) => added > 0 && task.key !== "lowStock");

    if (arrivals.length === 1) {
      const { task, added } = arrivals[0];
      const urgent = task.priority === "urgent";
      const title = `${added.toLocaleString()} new ${added === 1 ? task.noun[0] : task.noun[1]}`;
      showToast({
        title,
        description: sentenceCase(task.title),
        tone: urgent ? "urgent" : "info",
        action: { label: "View", onClick: () => navigate(task.route) },
      });
      ring(title, sentenceCase(task.title), urgent, task.route);
    } else if (arrivals.length > 1) {
      const summary = arrivals
        .map(({ task, added }) => `${added.toLocaleString()} ${added === 1 ? task.noun[0] : task.noun[1]}`)
        .join(", ");
      const urgent = arrivals.some(({ task }) => task.priority === "urgent");
      showToast({
        title: "New work arrived",
        description: sentenceCase(summary),
        tone: urgent ? "urgent" : "info",
        action: { label: "Open to-do list", onClick: () => { setPanelTab("todo"); setPanelOpen(true); } },
      });
      ring("New work arrived", sentenceCase(summary), urgent);
    }

    // A task that has just crossed into urgent, once per day.
    allTasks
      .filter((task) => task.priority === "urgent" && !(snoozes[task.key] > Date.now()))
      .forEach((task) => {
        const key = `${task.key}:${todayKey()}`;
        if (urgentSeenRef.current.has(key)) return;
        urgentSeenRef.current.add(key);
        // Ages arrive a moment after the first counts; what is already urgent
        // when the admin signs in is shown by the banner, not a toast.
        if (Date.now() - mountedAtRef.current < 30_000) return;
        if (arrivals.some((a) => a.task.key === task.key)) return;
        const text = task.bannerText ?? sentenceCase(task.title);
        showToast({
          title: "Needs attention now",
          description: text,
          tone: "urgent",
          action: { label: task.cta, onClick: () => navigate(task.route) },
        });
        ring("Needs attention now", text, true, task.route);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allTasks]);

  useEffect(() => {
    if (notificationsState !== "ready") return;
    const seen = seenNotificationIdsRef.current;
    const ids = new Set(notifications.map((item) => item.id));
    if (!seen) {
      seenNotificationIdsRef.current = ids;
      return;
    }
    const fresh = notifications.filter((item) => !seen.has(item.id) && !item.read && isAdminFacingUpdate(item));
    ids.forEach((id) => seen.add(id));
    if (fresh.length === 0) return;
    const title = fresh.length === 1 ? fresh[0].title : `${fresh.length} new updates`;
    const description = fresh.length === 1 ? fresh[0].message : fresh.slice(0, 2).map((item) => item.title).join(", ");
    showToast({
      title,
      description,
      tone: "info",
      action: { label: "View", onClick: () => { setPanelTab("updates"); setPanelOpen(true); } },
    });
    ring(title, description, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifications, notificationsState]);

  /* ---------- tab title ---------- */

  useEffect(() => {
    const page = resolvePageTitle(pathname);
    document.title = badgeCount > 0 ? `(${badgeCount > 99 ? "99+" : badgeCount}) ${page} · ODOS admin` : `${page} · ODOS admin`;
  }, [badgeCount, pathname]);

  useEffect(
    () => () => {
      document.title = "ODOS Admin";
    },
    [],
  );

  /* ---------- actions ---------- */

  const noteRead = useCallback((ids: string[]) => {
    const set = new Set(ids);
    setNotifications((current) => current.map((item) => (set.has(item.id) ? { ...item, read: true } : item)));
  }, []);

  const markRead = useCallback(
    async (item: NotificationItem) => {
      if (!token || item.read) return;
      noteRead([item.id]);
      try {
        await markNotificationRead(token, item.id);
      } catch (error) {
        setNotifications((current) => current.map((n) => (n.id === item.id ? { ...n, read: false } : n)));
        showToast({
          title: "Could not mark that as read",
          description: error instanceof Error ? error.message : "Check your connection and try again.",
          tone: "error",
        });
      }
    },
    [noteRead, showToast, token],
  );

  const markAllRead = useCallback(
    async (items?: NotificationItem[]) => {
      if (!token) return;
      const unread = (items ?? notifications).filter((item) => !item.read);
      if (unread.length === 0) return;
      noteRead(unread.map((item) => item.id));
      // There is no bulk endpoint, so mark each one, four at a time.
      const failed: string[] = [];
      const queue = [...unread];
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
      if (failed.length > 0) {
        const set = new Set(failed);
        setNotifications((current) => current.map((n) => (set.has(n.id) ? { ...n, read: false } : n)));
        showToast({
          title: `${failed.length} could not be marked as read`,
          description: "They are still unread. Try again in a moment.",
          tone: "error",
        });
      }
    },
    [noteRead, notifications, showToast, token],
  );

  const setPrefs = useCallback((next: AlertPrefs) => {
    setPrefsState(next);
    writeAlertPrefs(next);
  }, []);

  const snooze = useCallback((key: AlertTaskKey, until: number) => {
    setSnoozes((current) => {
      const next = { ...current, [key]: until };
      writeSnoozes(next);
      return next;
    });
  }, []);

  const unsnooze = useCallback((key: AlertTaskKey) => {
    setSnoozes((current) => {
      const next = { ...current };
      delete next[key];
      writeSnoozes(next);
      return next;
    });
  }, []);

  const dismissBanner = useCallback((key: AlertTaskKey) => {
    setBannerDismissals((current) => {
      const next = { ...current, [key]: todayKey() };
      writeBannerDismissals(next);
      return next;
    });
  }, []);

  const openPanel = useCallback((tab?: PanelTab) => {
    if (tab) setPanelTab(tab);
    setPanelOpen(true);
  }, []);
  const closePanel = useCallback(() => setPanelOpen(false), []);

  const value = useMemo<AlertCenterValue>(
    () => ({
      stats,
      tasks,
      openTasks,
      urgentTasks,
      bannerTasks,
      notifications,
      bellUpdates,
      notificationsState,
      notificationsHasMore,
      unreadCount,
      unreadCapped,
      taskCount,
      badgeCount,
      lastUpdatedAt,
      isRefreshing,
      refresh,
      markRead,
      markAllRead,
      noteRead,
      prefs,
      setPrefs,
      snooze,
      unsnooze,
      dismissBanner,
      panelOpen,
      panelTab,
      openPanel,
      closePanel,
    }),
    [
      badgeCount,
      bannerTasks,
      bellUpdates,
      closePanel,
      dismissBanner,
      isRefreshing,
      lastUpdatedAt,
      markAllRead,
      markRead,
      noteRead,
      notifications,
      notificationsHasMore,
      notificationsState,
      openPanel,
      openTasks,
      panelOpen,
      panelTab,
      prefs,
      refresh,
      setPrefs,
      snooze,
      stats,
      taskCount,
      tasks,
      unreadCapped,
      unreadCount,
      unsnooze,
      urgentTasks,
    ],
  );

  return <AlertCenterContext.Provider value={value}>{children}</AlertCenterContext.Provider>;
}

export function useAlertCenter() {
  const context = useContext(AlertCenterContext);
  if (!context) throw new Error("useAlertCenter must be used within AlertCenterProvider");
  return context;
}

/** For pages that may render outside the shell (returns null there). */
export function useOptionalAlertCenter() {
  return useContext(AlertCenterContext) ?? null;
}

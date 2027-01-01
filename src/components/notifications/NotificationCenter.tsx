import clsx from "clsx";
import { Bell, RefreshCw, Settings2, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { audienceForNotification, groupByDay, routeForNotification, formatRelativeShort } from "@/components/notifications/alertModel";
import { NotificationRow, TaskRow } from "@/components/notifications/NotificationRows";
import { useAlertCenter, type PanelTab } from "@/hooks/alertCenterContext";
import { useOverlayLock } from "@/hooks/useOverlayLock";
import type { NotificationItem } from "@/types";

const TABS: Array<{ id: PanelTab; label: string }> = [
  { id: "todo", label: "To do" },
  { id: "updates", label: "Updates" },
  { id: "all", label: "All" },
];

function AlertSettings({ onDone }: { onDone: () => void }) {
  const { prefs, setPrefs } = useAlertCenter();
  const supported = typeof Notification !== "undefined";
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    supported ? Notification.permission : "unsupported",
  );

  const toggleDesktop = async (checked: boolean) => {
    if (!checked) {
      setPrefs({ ...prefs, desktop: false });
      return;
    }
    if (!supported) return;
    let result = Notification.permission;
    // Asked only here, after an explicit click.
    if (result === "default") result = await Notification.requestPermission();
    setPermission(result);
    setPrefs({ ...prefs, desktop: result === "granted" });
  };

  const row = "flex cursor-pointer items-start gap-3 rounded-control px-2 py-2.5 hover:bg-surfaceMuted";
  const box =
    "mt-0.5 size-4 shrink-0 cursor-pointer rounded-[4px] border-lineStrong accent-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25";

  return (
    <div className="px-3 py-3">
      <h3 className="px-2 text-[13.5px] font-semibold text-ink">Alert me with</h3>
      <div className="mt-1 space-y-0.5">
        <label className={row}>
          <input
            type="checkbox"
            className={box}
            checked={prefs.desktop && permission === "granted"}
            disabled={permission === "unsupported"}
            onChange={(event) => void toggleDesktop(event.target.checked)}
          />
          <span className="min-w-0">
            <span className="block text-[14px] text-ink">Desktop notifications</span>
            <span className="block text-[13px] text-textMuted">
              {permission === "denied"
                ? "Blocked for this site. Allow notifications in your browser’s site settings, then tick this again."
                : permission === "unsupported"
                  ? "This browser does not support desktop notifications."
                  : "When new work arrives while this tab is in the background. Your browser asks first."}
            </span>
          </span>
        </label>
        <label className={row}>
          <input
            type="checkbox"
            className={box}
            checked={prefs.sound}
            onChange={(event) => setPrefs({ ...prefs, sound: event.target.checked })}
          />
          <span className="min-w-0">
            <span className="block text-[14px] text-ink">Sound</span>
            <span className="block text-[13px] text-textMuted">A short, quiet tone when new work arrives.</span>
          </span>
        </label>
        <label className={row}>
          <input
            type="checkbox"
            className={box}
            checked={prefs.onlyUrgent}
            onChange={(event) => setPrefs({ ...prefs, onlyUrgent: event.target.checked })}
          />
          <span className="min-w-0">
            <span className="block text-[14px] text-ink">Only for urgent items</span>
            <span className="block text-[13px] text-textMuted">
              Desktop notifications and sound stay quiet for everything else. In-app messages still show.
            </span>
          </span>
        </label>
      </div>
      <div className="mt-2 flex items-center justify-between px-2">
        <p className="text-[12.5px] text-textMuted">Saved in this browser only.</p>
        <button
          type="button"
          onClick={onDone}
          className="max-sm:min-h-10 h-8 rounded-control border border-lineStrong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-surfaceMuted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
        >
          Done
        </button>
      </div>
    </div>
  );
}

function GroupLabel({ children }: { children: string }) {
  return (
    <li className="sticky top-0 z-[1] border-b border-lineSoft bg-surface/95 px-4 py-1.5 text-[12.5px] font-medium text-textMuted backdrop-blur-sm">
      {children}
    </li>
  );
}

export function NotificationCenter() {
  const center = useAlertCenter();
  const {
    panelOpen,
    panelTab,
    openPanel,
    closePanel,
    openTasks,
    tasks,
    urgentTasks,
    bellUpdates: notifications,
    notificationsState,
    unreadCount,
    unreadCapped,
    taskCount,
    badgeCount,
    markRead,
    markAllRead,
    snooze,
    unsnooze,
    refresh,
    isRefreshing,
    lastUpdatedAt,
  } = center;
  const navigate = useNavigate();
  const panelId = useId();
  const titleId = useId();
  const bellRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  // On phones the panel is a full-screen sheet: lock the page and keep Tab inside.
  useOverlayLock(panelRef, panelOpen, "(max-width: 639px)");

  // Escape and outside click close; focus goes into the panel and back to the
  // bell afterwards.
  useEffect(() => {
    if (!panelOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePanel();
    };
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) closePanel();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
      else bellRef.current?.focus();
    };
  }, [closePanel, panelOpen]);

  useEffect(() => {
    if (!panelOpen) setShowSettings(false);
  }, [panelOpen]);

  const snoozedTasks = useMemo(() => tasks.filter((task) => task.snoozedUntil), [tasks]);
  const dayGroups = useMemo(() => groupByDay(notifications, (item) => item.createdAt), [notifications]);

  const openNotification = (item: NotificationItem) => {
    void markRead(item);
    const route = routeForNotification(item);
    if (route) {
      closePanel();
      navigate(route);
    }
  };

  const go = (route: string) => {
    closePanel();
    navigate(route);
  };

  const unreadLabel = unreadCapped ? `${unreadCount}+` : String(unreadCount);
  const taskTotal = taskCount;
  const ariaParts = [
    badgeCount > 0 ? `${taskTotal.toLocaleString()} waiting on you` : null,
    urgentTasks.length ? `${urgentTasks.length} urgent` : null,
    unreadCount > 0 ? `${unreadLabel} unread ${unreadCount === 1 ? "update" : "updates"}` : null,
  ].filter(Boolean);
  const ariaLabel = ariaParts.length ? `Notifications: ${ariaParts.join(", ")}` : "Notifications, nothing new";

  const todoList = (
    <>
      {openTasks.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-[14px] font-medium text-ink">Nothing is waiting on you</p>
          <p className="mx-auto mt-1 max-w-[30ch] text-[13px] text-textMuted">
            Queues are checked every minute. New orders, payouts and chats show up here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-lineSoft">
          {openTasks.map((task) => (
            <TaskRow
              key={task.key}
              task={task}
              onOpen={() => go(task.route)}
              onSnooze={(until) => snooze(task.key, until)}
            />
          ))}
        </ul>
      )}
      {snoozedTasks.length > 0 ? (
        <ul className="divide-y divide-lineSoft border-t border-lineSoft">
          <GroupLabel>{`Snoozed (${snoozedTasks.length})`}</GroupLabel>
          {snoozedTasks.map((task) => (
            <TaskRow
              key={task.key}
              task={task}
              snoozedUntil={task.snoozedUntil}
              onOpen={() => go(task.route)}
              onUnsnooze={() => unsnooze(task.key)}
            />
          ))}
        </ul>
      ) : null}
    </>
  );

  const updatesList =
    notificationsState === "forbidden" ? (
      <p className="px-5 py-8 text-center text-[13px] text-textMuted">
        Your role does not include platform notifications. Your tasks still show under To do.
      </p>
    ) : notificationsState === "error" ? (
      <div className="px-5 py-8 text-center">
        <p className="text-[14px] font-medium text-ink">Updates did not load</p>
        <p className="mt-1 text-[13px] text-textMuted">The server did not answer. Your tasks are unaffected.</p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="max-sm:min-h-10 mt-3 h-8 rounded-control border border-lineStrong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-surfaceMuted"
        >
          Try again
        </button>
      </div>
    ) : notificationsState !== "ready" ? (
      <ul aria-busy="true" aria-label="Loading updates" className="divide-y divide-lineSoft">
        {[0, 1, 2, 3].map((index) => (
          <li key={index} className="flex gap-3 px-4 py-3">
            <span className="mt-[7px] size-2 rounded-full bg-lineSoft" />
            <span className="flex-1 space-y-2">
              <span className="block h-3.5 w-2/3 rounded bg-lineSoft" />
              <span className="block h-3 w-full rounded bg-lineSoft" />
            </span>
          </li>
        ))}
      </ul>
    ) : notifications.length === 0 ? (
      <p className="px-5 py-8 text-center text-[13px] text-textMuted">
        No updates for you. Messages sent to customers are on the full notifications page.
      </p>
    ) : (
      <ul>
        {dayGroups.map((group) => (
          <li key={group.label}>
            <ul className="divide-y divide-lineSoft">
              <GroupLabel>{group.label}</GroupLabel>
              {group.items.map((item) => (
                <NotificationRow key={item.id} item={item} dense audience={audienceForNotification(item)} onOpen={() => openNotification(item)} />
              ))}
            </ul>
          </li>
        ))}
      </ul>
    );

  const tabCount: Record<PanelTab, string | null> = {
    todo: taskTotal > 0 ? (taskTotal > 99 ? "99+" : String(taskTotal)) : null,
    updates: unreadCount > 0 ? unreadLabel : null,
    all: null,
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={bellRef}
        type="button"
        onClick={() => (panelOpen ? closePanel() : openPanel())}
        aria-label={ariaLabel}
        aria-expanded={panelOpen}
        aria-controls={panelOpen ? panelId : undefined}
        aria-haspopup="dialog"
        className={clsx(
          "relative grid size-10 shrink-0 place-items-center rounded-control text-ink2 transition-colors hover:bg-navHover hover:text-ink lg:size-9",
          panelOpen && "bg-navSelected text-ink",
        )}
      >
        <Bell className="size-4" aria-hidden />
        {badgeCount > 0 ? (
          <span
            aria-hidden
            className={clsx(
              "absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[11px] font-semibold leading-none tabular-nums text-white ring-2 ring-canvas",
              urgentTasks.length > 0 ? "bg-accent" : "bg-ink",
            )}
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        ) : null}
        {unreadCount > 0 ? (
          // Unread updates: a dot, not a number. Orange = unread.
          <span
            aria-hidden
            className={clsx(
              "absolute size-2 rounded-full bg-accent ring-2 ring-canvas",
              badgeCount > 0 ? "bottom-1.5 right-1.5" : "right-2 top-2",
            )}
          />
        ) : null}
      </button>

      {panelOpen ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="z-50 flex animate-sheet-in flex-col bg-surface shadow-overlay outline-none max-sm:fixed max-sm:inset-0 sm:absolute sm:right-0 sm:top-[calc(100%+8px)] sm:max-h-[70vh] sm:w-[420px] sm:rounded-panel"
        >
          <div className="flex items-center gap-2 border-b border-lineSoft px-4 pb-0 pt-3">
            <div className="min-w-0 flex-1 pb-2">
              <h2 id={titleId} className="font-display text-[17px] font-semibold leading-6 text-ink">
                {showSettings ? "Alert settings" : "Notifications"}
              </h2>
              {!showSettings ? (
                <p className="text-[12.5px] text-textMuted">
                  {lastUpdatedAt ? `Checked ${formatRelativeShort(new Date(lastUpdatedAt).toISOString())}` : "Checking…"}
                  {urgentTasks.length > 0 ? (
                    <span className="text-accentHover">{`, ${urgentTasks.length} urgent`}</span>
                  ) : null}
                </p>
              ) : null}
            </div>
            <div className="-mr-1.5 flex items-center pb-2">
              {!showSettings ? (
                <button
                  type="button"
                  onClick={() => void refresh()}
                  disabled={isRefreshing}
                  aria-label="Check now"
                  title="Check now"
                  className="grid size-8 place-items-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink disabled:opacity-60 max-sm:size-10"
                >
                  <RefreshCw className={clsx("size-4", isRefreshing && "animate-spin")} strokeWidth={1.75} aria-hidden />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setShowSettings((value) => !value)}
                aria-pressed={showSettings}
                aria-label="Alert settings"
                title="Alert settings"
                className={clsx(
                  "grid size-8 place-items-center rounded-control transition-colors hover:bg-navHover hover:text-ink max-sm:size-10",
                  showSettings ? "bg-navSelected text-ink" : "text-textMuted",
                )}
              >
                <Settings2 className="size-4" strokeWidth={1.75} aria-hidden />
              </button>
              <button
                type="button"
                onClick={closePanel}
                aria-label="Close notifications"
                className="grid size-10 place-items-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink sm:hidden"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>

          {showSettings ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <AlertSettings onDone={() => setShowSettings(false)} />
            </div>
          ) : (
            <>
              <div role="tablist" aria-label="Notification views" className="flex gap-4 border-b border-lineSoft px-4">
                {TABS.map((tab) => {
                  const active = panelTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => openPanel(tab.id)}
                      onKeyDown={(event) => {
                        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                        const index = TABS.findIndex((t) => t.id === panelTab);
                        const next = TABS[(index + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
                        openPanel(next.id);
                        (event.currentTarget.parentElement?.querySelectorAll("button")[TABS.indexOf(next)] as HTMLButtonElement | undefined)?.focus();
                      }}
                      tabIndex={active ? 0 : -1}
                      className={clsx(
                        "relative -mb-px flex h-10 items-center gap-1.5 border-b-2 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25",
                        active ? "border-ink font-medium text-ink" : "border-transparent text-textMuted hover:text-ink",
                      )}
                    >
                      {tab.label}
                      {tabCount[tab.id] ? (
                        <span className="text-[12.5px] tabular-nums text-textMuted">{tabCount[tab.id]}</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {panelTab === "todo" ? todoList : null}
                {panelTab === "updates" ? updatesList : null}
                {panelTab === "all" ? (
                  <>
                    {openTasks.length > 0 ? (
                      <ul className="divide-y divide-lineSoft">
                        <GroupLabel>Waiting on you</GroupLabel>
                        {openTasks.map((task) => (
                          <TaskRow
                            key={task.key}
                            task={task}
                            onOpen={() => go(task.route)}
                            onSnooze={(until) => snooze(task.key, until)}
                          />
                        ))}
                      </ul>
                    ) : null}
                    {updatesList}
                  </>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-lineSoft px-3 py-2">
                {notificationsState === "ready" && panelTab !== "todo" && unreadCount > 0 ? (
                  <button
                    type="button"
                    disabled={unreadCount === 0 || markingAll}
                    onClick={async () => {
                      setMarkingAll(true);
                      await markAllRead(notifications);
                      setMarkingAll(false);
                    }}
                    className="h-8 rounded-control px-2.5 text-[13px] font-medium text-ink2 transition-colors hover:bg-navHover hover:text-ink disabled:text-textSubtle disabled:hover:bg-transparent max-sm:h-10"
                  >
                    {markingAll ? "Marking…" : "Mark all as read"}
                  </button>
                ) : panelTab !== "todo" ? (
                  <span />
                ) : (
                  <span className="px-2.5 text-[12.5px] text-textMuted">Snoozed tasks come back on their own.</span>
                )}
                {notificationsState !== "forbidden" ? (
                <button
                  type="button"
                  onClick={() => go("/notifications/full")}
                  className="h-8 rounded-control px-2.5 text-[13px] font-medium text-accent transition-colors hover:bg-navHover hover:text-accentHover max-sm:h-10"
                >
                  See all notifications
                </button>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

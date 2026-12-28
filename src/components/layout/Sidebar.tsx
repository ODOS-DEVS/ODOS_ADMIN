import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LogOut, X } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

import { UserAvatar } from "@/components/ui/UserAvatar";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useOpsQueueBadges } from "@/hooks/useOpsQueueBadges";
import { navGroups } from "@/components/layout/navGroups";
import { resolveEnvironment } from "@/utils/environment";
import { useOverlayLock } from "@/hooks/useOverlayLock";

const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribeDesktop(onChange: () => void) {
  const query = window.matchMedia(DESKTOP_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True from `lg` up, where the sidebar is permanent rather than a drawer. */
function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
}

type SidebarProps = {
  isOpen: boolean;
  onClose: () => void;
};

/**
 * Escape closes the drawer, and the page behind it stops scrolling while it is
 * open.
 *
 * Both only matter below `lg`, where the sidebar is a drawer. Above it the
 * sidebar is permanent furniture; the effect is keyed on `isOpen`, which only
 * ever becomes true from the mobile menu button, so it never fires there.
 */
function useDrawerDismiss(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  useDrawerDismiss(isOpen, onClose);
  const isDesktop = useIsDesktop();
  const asideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const isDrawerOpen = isOpen && !isDesktop;
  // The page behind stops scrolling and Tab stays inside while the drawer is open.
  useOverlayLock(asideRef, isDrawerOpen);

  // Focus moves into the drawer when it opens and back to the menu button after.
  useEffect(() => {
    if (!isDrawerOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    return () => {
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    };
  }, [isDrawerOpen]);
  const { adminUser, logout } = useAdminAuth();
  const { canAccessRoute } = useAdminPermissions();
  const { pathname } = useLocation();

  // Any navigation closes the drawer, including ones that don't come from a
  // nav link (search, a notification, the back button).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    onCloseRef.current();
  }, [pathname]);
  const { badges } = useOpsQueueBadges();
  const [navQuery, setNavQuery] = useState("");
  const environment = resolveEnvironment();
  const needle = navQuery.trim().toLowerCase();
  // The search only narrows what is shown; permission filtering runs first
  // and is unchanged.
  const visibleNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          canAccessRoute(item.to) &&
          (!needle ||
            item.label.toLowerCase().includes(needle) ||
            group.label.toLowerCase().includes(needle)),
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-ink/40 transition-opacity lg:hidden ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
        aria-hidden
      />
      <aside
        ref={asideRef}
        aria-label="Main navigation"
        // Off-screen on phones: keep it out of the tab order and away from screen readers.
        inert={!isDesktop && !isOpen}
        {...(isDrawerOpen ? { role: "dialog", "aria-modal": true } : {})}
        className={`fixed left-0 top-0 z-40 flex h-screen h-dvh w-[15rem] max-w-[85vw] flex-col border-r border-line bg-canvas transition-transform duration-200 lg:max-w-none lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-2 px-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-1.5 leading-5">
              <span className="font-display text-[17px] font-bold text-ink">odos</span>
              <span className="text-sm text-textMuted">admin</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-textMuted">
              <span className={`size-1.5 rounded-full ${environment.dotClass}`} aria-hidden />
              {environment.label}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="grid size-10 shrink-0 place-items-center rounded-control text-ink2 transition-colors hover:bg-navHover hover:text-ink lg:hidden"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="px-3">
          <SearchInput
            placeholder="Search navigation…"
            aria-label="Filter navigation"
            value={navQuery}
            onChange={(event) => setNavQuery(event.target.value)}
            className="h-8"
          />
        </div>

        <nav className="mt-4 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]" aria-label="Admin navigation">
          {visibleNavGroups.length === 0 ? (
            <p className="px-2.5 text-[13px] text-textMuted">No pages match “{navQuery.trim()}”.</p>
          ) : null}
          {visibleNavGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-2.5 text-xs font-medium text-textMuted">{group.label}</p>
              <div className="space-y-px">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const badge = item.badgeKey ? badges[item.badgeKey] : 0;
                  // A parent entry whose sub-path has its own entry (Resources /
                  // Guided videos) stops highlighting there, so only one is lit.
                  const yieldsHere = Boolean(item.inactiveUnder?.some((prefix) => pathname.startsWith(prefix)));
                  return (
                    <NavLink
                      key={item.to + item.label}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive: matched }) => {
                        const isActive = matched && !yieldsHere;
                        return `group relative flex min-h-[34px] items-center gap-2.5 rounded-control px-2.5 py-1.5 text-sm transition-colors duration-100 max-lg:min-h-11 ${
                          isActive
                            ? "bg-navSelected font-medium text-ink before:absolute before:left-0 before:top-1/2 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-accent"
                            : "text-ink2 hover:bg-navHover hover:text-ink"
                        }`;
                      }}
                    >
                      {({ isActive: matched }) => {
                        const isActive = matched && !yieldsHere;
                        return (
                        <>
                          <Icon
                            className={`size-4 shrink-0 ${isActive ? "text-ink" : "text-textMuted group-hover:text-ink2"}`}
                            strokeWidth={1.75}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {badge > 0 ? (
                            <span
                              className={`ml-auto shrink-0 text-xs font-medium tabular-nums ${
                                isActive ? "text-ink" : "text-textMuted"
                              }`}
                            >
                              {badge > 99 ? "99+" : badge}
                            </span>
                          ) : null}
                        </>
                        );
                      }}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-line px-3 py-3">
          <div className="flex items-center gap-2.5 px-1 py-1">
            <UserAvatar
              name={adminUser?.fullName ?? "ODOS Admin"}
              imageUrl={adminUser?.avatarUrl}
              size="sm"
              className="size-8 shrink-0 text-xs"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-ink">
                {adminUser?.fullName ?? "ODOS Admin"}
              </p>
              <p className="truncate text-[12.5px] text-textMuted">
                {adminUser?.email ?? "admin@odos.app"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="mt-1 flex min-h-[34px] w-full items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left text-sm text-ink2 transition-colors hover:bg-navHover hover:text-ink max-lg:min-h-11"
          >
            <LogOut className="size-4 shrink-0 text-textMuted" strokeWidth={1.75} aria-hidden />
            Log out
          </button>
        </div>
      </aside>
    </>
  );
}

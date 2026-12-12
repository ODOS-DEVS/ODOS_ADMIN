import { useEffect } from "react";
import { X } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";

import { NAV_GROUPS, findNavItem, type NavCount } from "@/components/layout/navigation";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useOpsQueueBadges } from "@/hooks/useOpsQueueBadges";

type SidebarProps = {
  isOpen: boolean;
  onClose: () => void;
  onOpenCommandPalette: () => void;
};

/**
 * Escape closes the drawer, and the page behind it stops scrolling while it is
 * open. Both only matter below `lg`, where the sidebar is a drawer; above it
 * the sidebar is permanent furniture and `isOpen` never becomes true.
 */
function useDrawerDismiss(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);
}

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((segment) => segment[0])
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function Sidebar({ isOpen, onClose, onOpenCommandPalette }: SidebarProps) {
  useDrawerDismiss(isOpen, onClose);
  const { adminUser } = useAdminAuth();
  const { canAccess, level } = useAdminPermissions();
  const { badges, counts } = useOpsQueueBadges();
  const { pathname } = useLocation();

  const activeItem = findNavItem(pathname)?.item;

  // `counts` are totals (how big the catalogue is); `badges` are work waiting.
  // Only the review queue's number is drawn in the accent — it is the one
  // figure in the sidebar that is asking to be acted on, and colouring the
  // others too would make none of them mean anything.
  const countFor = (key: NavCount): { value: number; urgent: boolean } => {
    switch (key) {
      case "reviewQueue":
        return { value: badges.reviewQueueTotal, urgent: true };
      case "pendingOrders":
        return { value: badges.pendingOrders, urgent: false };
      case "supportWaiting":
        return { value: badges.supportWaitingOnAdmin, urgent: false };
      case "totalProducts":
        return { value: counts.totalProducts, urgent: false };
    }
  };

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccess(item.feature)),
  })).filter((group) => group.items.length > 0);

  const fullName = adminUser?.fullName ?? "ODOS Admin";
  const roleLabel =
    level === "super_admin"
      ? "Super admin"
      : level.charAt(0).toUpperCase() + level.slice(1).replace(/_/g, " ");

  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-ink/50 transition lg:hidden ${
          isOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
      />
      <aside
        className={`fixed left-0 top-0 z-40 flex h-screen w-sidebar max-w-[85vw] flex-col bg-sidebar transition-transform duration-200 lg:max-w-none lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center rounded-control bg-accent text-[13px] font-semibold lowercase text-accentForeground"
          >
            o
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-section font-semibold text-white">odos</span>
            <span className="block truncate text-micro text-sidebarLabel">Admin · Accra</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="grid size-7 shrink-0 place-items-center rounded-control text-sidebarText transition hover:bg-sidebarHover hover:text-white lg:hidden"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* The sidebar's search box used to filter the nav, which is a job
            nobody needs doing. It now opens the ⌘K palette, which searches the
            data instead. */}
        <div className="px-3 pb-2">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex h-8 w-full items-center gap-2 rounded-control bg-sidebarHover px-2.5 text-left text-body text-sidebarText transition hover:bg-sidebarActive hover:text-white"
          >
            <span className="min-w-0 flex-1 truncate">Jump to…</span>
            <kbd className="shrink-0 font-sans text-micro text-sidebarLabel">⌘K</kbd>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Admin navigation">
          {visibleGroups.map((group, groupIndex) => (
            <div key={group.label} className={groupIndex === 0 ? "" : "mt-4"}>
              {/* The first group sits directly under the brand, which reads as
                  its heading; a "Daily work" label there would be noise. */}
              {groupIndex === 0 ? null : (
                <p className="mb-1 px-2.5 text-micro font-medium uppercase tracking-[0.06em] text-sidebarLabel">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const count = item.count ? countFor(item.count) : null;
                const isActive = activeItem?.to === item.to;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onClose}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex h-8 items-center gap-2 rounded-control px-2.5 text-body transition ${
                      isActive
                        ? "bg-sidebarActive font-medium text-white"
                        : "text-sidebarText hover:bg-sidebarHover hover:text-white"
                    }`}
                  >
                    {isActive ? (
                      <span
                        aria-hidden
                        className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r bg-accent"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {count && count.value > 0 ? (
                      <span
                        className={`shrink-0 text-label tabular-nums ${
                          count.urgent ? "text-accent" : "text-sidebarLabel"
                        }`}
                      >
                        {count.value > 999 ? "999+" : count.value}
                      </span>
                    ) : null}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 border-t border-sidebarLine px-4 py-3">
          <span
            aria-hidden
            className="grid size-7 shrink-0 place-items-center rounded-full bg-sidebarActive text-micro font-medium text-white"
          >
            {initialsOf(fullName)}
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-body text-white">{fullName}</span>
            <span className="block truncate text-micro text-sidebarLabel">{roleLabel}</span>
          </span>
        </div>
      </aside>
    </>
  );
}

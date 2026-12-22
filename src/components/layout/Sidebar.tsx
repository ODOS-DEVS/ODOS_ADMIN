import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BanknoteArrowDown,
  BarChart3,
  Bell,
  Boxes,
  Handshake,
  FolderKanban,
  Landmark,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquareMore,
  Package,
  RefreshCcw,
  Shield,
  ShoppingBag,
  Star,
  Store,
  Tags,
  TicketPercent,
  Truck,
  UserCog,
  Users,
  Video,
  Wallet,
  Warehouse,
  ShieldCheck,
  KeyRound,
  ScrollText,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { NavLink } from "react-router-dom";

import { UserAvatar } from "@/components/ui/UserAvatar";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useOpsQueueBadges } from "@/hooks/useOpsQueueBadges";
import { resolveEnvironment } from "@/utils/environment";

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  badgeKey?: keyof ReturnType<typeof useOpsQueueBadges>["badges"];
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

/**
 * Nav order follows BRIEF.md section 4.
 *
 * Commerce moves to second, directly under Overview: Orders, Payouts and
 * Deliveries are where work waits, and they sat below the fold behind People,
 * Catalog and Marketing — so the queues needing attention were the ones you
 * had to scroll to find.
 *
 * Payouts moves out of Finance for the same reason. It is a queue with
 * requests pending, not a report, and belongs beside the other queues rather
 * than next to the ledger.
 *
 * "Command" becomes "Overview" — it describes what the pages are rather than
 * striking a pose.
 *
 * Groups past People are this product's own surface, which the brief's
 * four-group sketch does not cover; they keep their relative order below the
 * named ones so no route is lost.
 */
const navGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/audit", label: "Audit log", icon: Shield },
    ],
  },
  {
    label: "Commerce",
    items: [
      {
        to: "/orders/full",
        label: "Orders",
        icon: ShoppingBag,
        badgeKey: "pendingOrders",
      },
      {
        to: "/returns/full",
        label: "Returns",
        icon: RefreshCcw,
        badgeKey: "openReturnRequests",
      },
      {
        to: "/payouts",
        label: "Payouts",
        icon: Wallet,
        badgeKey: "pendingWithdrawals",
      },
      { to: "/delivery-settings", label: "Delivery", icon: Truck },
    ],
  },
  {
    label: "Catalog",
    items: [
      { to: "/stores/full", label: "Stores", icon: Store },
      { to: "/markets/full", label: "Markets", icon: Warehouse },
      { to: "/categories/full", label: "Categories", icon: Tags },
      {
        to: "/products/full",
        label: "Products",
        icon: Package,
        badgeKey: "pendingProducts",
      },
    ],
  },
  {
    label: "People",
    items: [
      { to: "/users/full", label: "Users", icon: Users },
      { to: "/vendors/full", label: "Vendors", icon: UserCog },
      {
        to: "/vendor-applications/full",
        label: "Vendor applications",
        icon: FolderKanban,
        badgeKey: "pendingVendorApplications",
      },
    ],
  },
  {
    label: "Services",
    items: [{ to: "/services/full", label: "Service marketplace", icon: Wrench }],
  },
  {
    label: "Marketing",
    items: [
      { to: "/vouchers/full", label: "Vouchers", icon: TicketPercent },
      { to: "/promo-banners/full", label: "Promo banners", icon: Megaphone },
      { to: "/merchandising-campaigns/full", label: "Campaigns", icon: Tags },
      { to: "/negotiations/full", label: "Negotiations", icon: Handshake },
      { to: "/flash-sale-events/full", label: "Flash sale events", icon: Zap },
      { to: "/promo-analytics/full", label: "Promo performance", icon: BarChart3 },
      { to: "/guide-videos", label: "Guide videos", icon: Video },
    ],
  },
  {
    label: "Finance",
    items: [
      { to: "/finance/full", label: "Finance", icon: Landmark },
      { to: "/refunds/full", label: "Refunds & cancellations", icon: BanknoteArrowDown },
    ],
  },
  {
    label: "Community",
    items: [
      { to: "/reviews/full", label: "Reviews", icon: Star },
      {
        to: "/support-chats/full",
        label: "Support chats",
        icon: MessageSquareMore,
        badgeKey: "supportWaitingOnAdmin",
      },
      { to: "/notifications/full", label: "Notifications", icon: Bell },
    ],
  },
  {
    label: "Administration",
    items: [
      { to: "/administrators/full", label: "Administrators", icon: ShieldCheck },
      { to: "/roles/full", label: "Roles & permissions", icon: KeyRound },
      { to: "/audit", label: "Activity & audit", icon: ScrollText },
    ],
  },
  {
    label: "System",
    items: [{ to: "/settings", label: "Settings", icon: Boxes }],
  },
];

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
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  useDrawerDismiss(isOpen, onClose);
  const { adminUser, logout } = useAdminAuth();
  const { canAccessRoute } = useAdminPermissions();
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
        aria-label="Main navigation"
        className={`fixed left-0 top-0 z-40 flex h-screen w-[15rem] max-w-[85vw] flex-col border-r border-line bg-canvas transition-transform duration-200 lg:max-w-none lg:translate-x-0 ${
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

        <nav className="mt-4 flex-1 space-y-5 overflow-y-auto px-3 pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)]" aria-label="Admin navigation">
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
                  return (
                    <NavLink
                      key={item.to + item.label}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `group relative flex min-h-[34px] items-center gap-2.5 rounded-control px-2.5 py-1.5 text-sm transition-colors duration-100 max-lg:min-h-11 ${
                          isActive
                            ? "bg-navSelected font-medium text-ink before:absolute before:left-0 before:top-1/2 before:h-4 before:w-0.5 before:-translate-y-1/2 before:rounded-full before:bg-accent"
                            : "text-ink2 hover:bg-navHover hover:text-ink"
                        }`
                      }
                    >
                      {({ isActive }) => (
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
                      )}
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

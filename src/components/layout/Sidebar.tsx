import { useEffect } from "react";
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

import { Button } from "@/components/ui/Button";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useOpsQueueBadges } from "@/hooks/useOpsQueueBadges";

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
  const visibleNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessRoute(item.to)),
    }))
    .filter((group) => group.items.length > 0);
  const initials = adminUser?.fullName
    ?.split(" ")
    .map((segment) => segment[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-ink/40 backdrop-blur-[1px] transition lg:hidden ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
      />
      <aside
        className={`fixed left-0 top-0 z-40 flex h-screen w-[17rem] max-w-[85vw] flex-col gap-1 border-r border-line bg-surface px-4 py-5 transition-transform duration-300 lg:max-w-none lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-control bg-accentSoft text-sm font-bold text-accent">
            O
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-textStrong">odos admin</p>
            <p className="truncate text-xs text-textMuted">Business operations</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="grid size-9 shrink-0 place-items-center rounded-full text-textMuted transition hover:bg-surfaceMuted hover:text-textStrong lg:hidden"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="mt-5">
          <SearchInput placeholder="Search navigation…" aria-label="Filter navigation" />
        </div>

        <nav className="mt-5 flex-1 space-y-6 overflow-y-auto pr-0.5" aria-label="Admin navigation">
          {visibleNavGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-2 px-3 text-[11px] font-semibold tracking-wide text-textMuted uppercase">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const badge = item.badgeKey ? badges[item.badgeKey] : 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition ${
                          isActive
                            ? "bg-accentSoft text-accent"
                            : "text-textMuted hover:bg-surfaceMuted hover:text-textStrong"
                        }`
                      }
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {badge > 0 ? (
                        <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-surfaceMuted px-1.5 text-[11px] font-semibold tabular-nums text-textStrong">
                          {badge > 99 ? "99+" : badge}
                        </span>
                      ) : null}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-4 border-t border-line pt-4">
          <div className="flex items-center gap-2.5 rounded-control px-2 py-1.5">
            <UserAvatar
              name={adminUser?.fullName ?? "ODOS Admin"}
              imageUrl={adminUser?.avatarUrl}
              size="sm"
              className="size-8 shrink-0 text-[11px]"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-textStrong">
                {adminUser?.fullName ?? "ODOS Admin"}
              </p>
              <p className="truncate text-xs text-textMuted">
                {adminUser?.email ?? "admin@odos.app"}
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            className="mt-2 w-full justify-start px-2"
            leftIcon={<LogOut className="size-4" />}
            onClick={logout}
          >
            Logout
          </Button>
        </div>
      </aside>
    </>
  );
}

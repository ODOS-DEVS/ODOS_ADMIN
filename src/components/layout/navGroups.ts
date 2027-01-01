import type { LucideIcon } from "lucide-react";
import {
  BanknoteArrowDown,
  BarChart3,
  Bell,
  Bike,
  Flag,
  Gauge,
  HandCoins,
  MapPinned,
  Receipt,
  Route,
  Siren,
  Waypoints,
  Boxes,
  Handshake,
  FolderKanban,
  Landmark,
  LayoutDashboard,
  Library,
  Mail,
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
  Zap,
} from "lucide-react";

import type { OpsQueueBadges } from "@/hooks/useOpsQueueBadges";
import { resolveEnvironment } from "@/utils/environment";

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  badgeKey?: keyof OpsQueueBadges;
  /** Path prefixes under `to` that have their own entry; this one is not highlighted there. */
  inactiveUnder?: string[];
};

export type NavGroup = {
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
export const navGroups: NavGroup[] = [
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
    ],
  },
  {
    // Delivery sits right under Commerce: it is the other place where work
    // waits (deliveries with no rider, riders waiting for approval).
    label: "Delivery",
    items: [
      { to: "/delivery/overview", label: "Delivery overview", icon: Gauge },
      { to: "/delivery/alerts", label: "Rider alerts", icon: Siren, badgeKey: "openRiderAlerts" },
      { to: "/delivery/deliveries", label: "Deliveries", icon: Truck },
      { to: "/delivery/trips", label: "Trips", icon: Waypoints },
      { to: "/delivery/riders", label: "Riders", icon: Bike },
      { to: "/delivery/vendors", label: "Vendor fleets", icon: Store },
      { to: "/delivery/zones", label: "Zones & pricing", icon: MapPinned },
      { to: "/delivery/payouts", label: "Rider payouts", icon: HandCoins, badgeKey: "pendingRiderPayouts" },
      { to: "/orders/delivery-ops", label: "Order pipeline", icon: Route },
      { to: "/delivery-settings", label: "Shopper delivery fees", icon: Receipt },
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
      // Staging keeps email instead of sending it; production has no outbox.
      ...(resolveEnvironment().key === "production"
        ? []
        : [{ to: "/email-outbox", label: "Email outbox", icon: Mail }]),
    ],
  },
  {
    label: "Services",
    items: [
      {
        to: "/services/full",
        label: "Services & approvals",
        icon: Wrench,
        badgeKey: "pendingServiceApprovals",
      },
    ],
  },
  {
    label: "Marketing",
    items: [
      { to: "/vouchers/full", label: "Vouchers", icon: TicketPercent },
      { to: "/promo-banners/full", label: "Promo banners", icon: Megaphone },
      { to: "/merchandising-campaigns/full", label: "Campaigns", icon: Tags },
      { to: "/negotiations/full", label: "Negotiations", icon: Handshake },
      {
        to: "/flash-sale-events/full",
        label: "Flash sales & approvals",
        icon: Zap,
        badgeKey: "pendingFlashSaleNominations",
      },
      { to: "/promo-analytics/full", label: "Promo performance", icon: BarChart3 },
    ],
  },
  {
    // Resources: the public Explore & Learn hub, and the guided videos it
    // shares with the mobile app. Two entries so a role with only the guides
    // permission still finds its videos.
    label: "Resources",
    items: [
      { to: "/resources", label: "Resources", icon: Library, inactiveUnder: ["/resources/guided-videos"] },
      { to: "/resources/guided-videos", label: "Guided videos", icon: Video },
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
      { to: "/reports/full", label: "Reports", icon: Flag, badgeKey: "openReports" },
      {
        to: "/support-chats/full",
        label: "Support inbox",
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


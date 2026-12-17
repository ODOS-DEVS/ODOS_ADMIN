/**
 * The console's navigation, as data.
 *
 * One list drives the sidebar, the breadcrumb in the top bar, the ⌘K palette
 * and the browser title. They used to be four separate tables that disagreed
 * with each other — the sidebar offered "Vendor applications" while the title
 * map called the same page "Applications", and the palette knew about neither.
 *
 * The redesign cuts 33 destinations to 22 (see design/figma-reference/_shell.txt).
 * Nothing is deleted: the pages that lost their nav entry are still routed and
 * still reachable from the screen that owns them — Returns from Refunds,
 * Delivery ops from Orders, the studios from their list page. They left the
 * sidebar because a list of 33 is a list nobody reads.
 */

/** Which live count, if any, rides on the right of a nav item. */
export type NavCount =
  /** Work waiting on an admin. Drawn in the accent — it is the one number
   *  in the sidebar that is asking for something. */
  | "reviewQueue"
  /** Orders that have not been fulfilled. Informational, drawn muted. */
  | "pendingOrders"
  /** Catalogue size. Informational, drawn muted. */
  | "totalProducts"
  /** Support threads with no admin reply. Informational, drawn muted. */
  | "supportWaiting";

export type NavItem = {
  label: string;
  to: string;
  /** Permission feature from ROUTE_FEATURES; the sidebar hides what you can't open. */
  feature: string;
  count?: NavCount;
  /** Extra paths that should light this item up (detail pages, tabs). */
  matches?: string[];
};

export type NavGroup = {
  /** Rendered above the group, uppercase and muted. The first group's label is
   *  suppressed in the sidebar — the brand sits where its heading would be —
   *  but it is still used by the breadcrumb. */
  label: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Daily work",
    items: [
      { label: "Dashboard", to: "/dashboard", feature: "dashboard" },
      { label: "Analytics", to: "/analytics", feature: "analytics" },
      {
        label: "Review queue",
        to: "/review-queue",
        feature: "dashboard",
        count: "reviewQueue",
        matches: ["/vendor-applications"],
      },
      {
        label: "Orders",
        to: "/orders",
        feature: "orders",
        count: "pendingOrders",
        matches: ["/delivery-ops"],
      },
    ],
  },
  {
    label: "Catalog",
    items: [
      { label: "Products", to: "/products", feature: "products", count: "totalProducts" },
      { label: "Stores", to: "/stores", feature: "stores" },
      {
        label: "Categories & markets",
        to: "/categories",
        feature: "categories",
        matches: ["/markets"],
      },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Customers", to: "/customers", feature: "users" },
      { label: "Vendors", to: "/vendors", feature: "vendors" },
    ],
  },
  {
    label: "Money",
    items: [
      { label: "Finance", to: "/finance", feature: "finance" },
      { label: "Payouts", to: "/payouts", feature: "payouts" },
      { label: "Refunds", to: "/refunds", feature: "finance", matches: ["/returns"] },
    ],
  },
  {
    label: "Growth",
    items: [
      {
        label: "Vouchers & campaigns",
        to: "/vouchers",
        feature: "promotions",
        matches: ["/promo-banners", "/merchandising-campaigns", "/promo-analytics"],
      },
      { label: "Home page", to: "/homepage", feature: "promotions" },
      { label: "Flash sales", to: "/flash-sales", feature: "promotions" },
      { label: "Negotiations", to: "/negotiations", feature: "promotions" },
    ],
  },
  {
    label: "Support",
    items: [
      { label: "Inbox", to: "/inbox", feature: "support", count: "supportWaiting" },
      { label: "Reviews", to: "/reviews", feature: "reviews" },
      { label: "Notifications", to: "/notifications", feature: "notifications" },
    ],
  },
  {
    label: "Settings",
    items: [
      { label: "General", to: "/settings", feature: "dashboard", matches: ["/guide-videos"] },
      { label: "Delivery", to: "/delivery", feature: "delivery" },
      { label: "Admins & roles", to: "/admins", feature: "admins" },
      { label: "Audit log", to: "/audit", feature: "audit_log" },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** The nav entry a pathname belongs under, longest prefix first so
 *  `/orders/ORD-1` resolves to Orders rather than to nothing. */
export function findNavItem(pathname: string): { group: NavGroup; item: NavItem } | null {
  const path = pathname.split("?")[0];
  let best: { group: NavGroup; item: NavItem; score: number } | null = null;

  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      for (const candidate of [item.to, ...(item.matches ?? [])]) {
        if (path !== candidate && !path.startsWith(`${candidate}/`)) continue;
        const score = candidate.length;
        if (!best || score > best.score) best = { group, item, score };
      }
    }
  }

  return best ? { group: best.group, item: best.item } : null;
}

export type Crumb = { label: string; to?: string };

/**
 * Breadcrumb for the top bar: group, then page, then the record if the URL
 * names one. The dashboard is a single "Home" crumb — it is the root, and
 * "Daily work / Dashboard" would be two words for one place.
 */
export function resolveCrumbs(pathname: string, recordLabel?: string): Crumb[] {
  const path = pathname.split("?")[0];
  if (path === "/" || path === "/dashboard") return [{ label: "Home" }];

  const match = findNavItem(path);
  if (!match) return [{ label: "Home", to: "/dashboard" }];

  const crumbs: Crumb[] = [
    { label: match.group.label },
    { label: match.item.label, to: match.item.to },
  ];

  // A trailing segment that is not part of the nav entry is a record id.
  const tail = path.slice(match.item.to.length).split("/").filter(Boolean);
  if (tail.length > 0) {
    const last = decodeURIComponent(tail[tail.length - 1]);
    // Pages publish a human name through useRecordCrumb once the record
    // loads. Until then — and if one forgets — an opaque id is shortened
    // rather than printed in full: a 36-character UUID in the breadcrumb
    // tells the reader nothing and takes a whole line doing it.
    const isOpaqueId = /^[0-9a-f-]{16,}$/i.test(last);
    crumbs.push({ label: recordLabel ?? (isOpaqueId ? `${last.slice(0, 8)}…` : last) });
  }

  return crumbs;
}

/** Browser/document title for a route. */
export function resolvePageTitle(pathname: string): string {
  return findNavItem(pathname)?.item.label ?? "ODOS Admin";
}

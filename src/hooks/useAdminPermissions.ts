import { useMemo } from "react";

import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useEffectivePermissions } from "@/hooks/useEffectivePermissions";

export type AdminPermissionLevel =
  | "super_admin"
  | "admin"
  | "support"
  | "finance"
  | "inventory"
  | "marketing"
  | "moderator"
  | "analyst";

const PERMISSION_FEATURES: Record<AdminPermissionLevel, Set<string> | "*"> = {
  super_admin: "*",
  admin: new Set([
    "dashboard",
    "analytics",
    "audit_log",
    "users",
    "vendors",
    "orders",
    "returns",
    "products",
    "stores",
    "markets",
    "categories",
    "guides",
    "promotions",
    "reviews",
    "notifications",
    "support",
    "delivery",
    "finance",
    "payouts",
  ]),
  support: new Set([
    "dashboard",
    "audit_log",
    "guides",
    "users",
    "orders",
    "returns",
    "notifications",
    "support",
  ]),
  finance: new Set([
    "dashboard",
    "analytics",
    "audit_log",
    "finance",
    "payouts",
    "orders",
  ]),
  inventory: new Set([
    "dashboard",
    "audit_log",
    "products",
    "stores",
    "markets",
    "categories",
    "promotions",
  ]),
  marketing: new Set([
    "dashboard",
    "analytics",
    "audit_log",
    "guides",
    "promotions",
    "notifications",
    "products",
  ]),
  moderator: new Set([
    "dashboard",
    "audit_log",
    "products",
    "reviews",
    "vendors",
    "notifications",
    "support",
  ]),
  analyst: new Set(["dashboard", "analytics", "audit_log"]),
};

export const ROUTE_FEATURES: Record<string, string> = {
  // Canonical paths only — legacy URLs are rewritten by routeAliases.ts before
  // a route is ever matched, so there is one entry per destination.
  //
  // Lookup is longest-prefix, so a nested path inherits its parent's feature
  // unless it names its own: /categories/markets is gated on markets while
  // /categories is gated on categories.
  "/dashboard": "dashboard",
  "/analytics": "analytics",
  // The review queue is a view onto five other modules. Opening it needs no
  // more than the dashboard; each tab is hidden unless you can act on it.
  "/review-queue": "dashboard",
  "/review-queue/vendor-applications": "vendors",
  "/orders": "orders",

  "/products": "products",
  "/stores": "stores",
  "/categories": "categories",
  "/categories/markets": "markets",

  "/customers": "users",
  "/vendors": "vendors",

  "/finance": "finance",
  "/payouts": "payouts",
  // The page reads /admin/order-refunds (finance admin) and resolves held
  // cancellations (orders admin); "finance" is the narrower of the two bands
  // and is what the money side of the page needs.
  "/refunds": "finance",
  "/refunds/returns": "returns",

  "/vouchers": "promotions",
  "/flash-sales": "promotions",
  "/negotiations": "promotions",

  "/inbox": "support",
  "/reviews": "reviews",
  "/notifications": "notifications",

  "/settings": "dashboard",
  "/settings/guides": "guides",
  "/delivery": "delivery",
  // Gated on the "admins" module, which only the super admin and anyone
  // explicitly granted admins.* holds.
  "/admins": "admins",
  "/audit": "audit_log",

  // Off the sidebar but routed. /services had no entry at all before, so
  // canAccessRoute fell through to its fail-closed default and the page was
  // unreachable for everyone including the super admin.
  "/services": "products",
};

function normalizePermission(value: string | null | undefined): AdminPermissionLevel {
  const raw = (value ?? "").trim().toLowerCase();
  if (raw && raw in PERMISSION_FEATURES) {
    return raw as AdminPermissionLevel;
  }
  // Fail closed for unknown bands; treat missing as full admin for legacy accounts.
  if (!raw) {
    return "admin";
  }
  return "analyst";
}

/**
 * What the signed-in administrator may reach.
 *
 * Prefers the server's answer (`useEffectivePermissions`, which calls
 * `/admin/me/permissions`) and falls back to the permission band baked into the
 * tables above only while that request is in flight or has failed. The band
 * copy is kept for exactly that reason and for nothing else — it is a
 * duplicate of backend rules and will drift, so it must never be the first
 * answer once a real one is available.
 *
 * Either way this only decides what is rendered. Every protected call is
 * checked again by the API, which is the actual boundary.
 */
export function useAdminPermissions() {
  const { adminUser } = useAdminAuth();
  const live = useEffectivePermissions();

  return useMemo(() => {
    const level = normalizePermission(adminUser?.adminPermission);
    const allowed = PERMISSION_FEATURES[level];

    const canAccess = (feature: string) => {
      // Server first.
      if (!live.isUnknown) return live.hasModule(feature);
      if (allowed === "*") return true;
      return allowed.has(feature);
    };

    const canAccessRoute = (route: string) => {
      const normalized = route.split("?")[0] || route;
      const exact = ROUTE_FEATURES[normalized];
      if (exact) {
        return canAccess(exact);
      }
      // Match nested full-studio routes (e.g. /vouchers/full/:id).
      const prefixMatch = Object.keys(ROUTE_FEATURES)
        .filter((key) => normalized === key || normalized.startsWith(`${key}/`))
        .sort((a, b) => b.length - a.length)[0];
      if (!prefixMatch) {
        return false;
      }
      return canAccess(ROUTE_FEATURES[prefixMatch]);
    };

    return {
      level,
      isSuperAdmin: live.isUnknown ? level === "super_admin" : live.data!.isSuperAdmin,
      canAccess,
      canAccessRoute,
      /** One specific action, e.g. "vendors.approve". Server-only — the band
       *  cannot answer at this granularity, so it reports false while unknown. */
      can: (code: string) => (live.isUnknown ? false : live.has(code)),
      canAny: (...codes: string[]) => (live.isUnknown ? false : live.hasAny(...codes)),
      roles: live.data?.roles ?? [],
      isLoadingPermissions: live.isLoading && live.isUnknown,
    };
  }, [adminUser?.adminPermission, live]);
}

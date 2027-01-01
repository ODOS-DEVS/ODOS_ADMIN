import { useMemo } from "react";

import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useEffectivePermissions } from "@/hooks/useEffectivePermissions";
import { actionDeniedReason, type AdminAction } from "@/permissions/adminActions";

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
    "services",
    "guides",
    "resources",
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
    "resources",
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
    "resources",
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
  "/dashboard": "dashboard",
  "/analytics": "analytics",
  // Its own path, not a child of /analytics, so the prefix match never reached it
  // and every role, super admins included, was refused.
  "/analytics-dashboard": "analytics",
  "/audit": "audit_log",
  "/users": "users",
  // Staging only: codes belong to user accounts, so the users band reads them.
  "/email-outbox": "users",
  "/vendors": "vendors",
  "/vendor-applications": "vendors",
  "/stores": "stores",
  "/markets": "markets",
  "/categories": "categories",
  // Absent until now, which hid the services marketplace from everyone --
  // including super admins. `canAccessRoute` returns false when a route has
  // no feature at all, and the "*" band is only consulted *after* a feature
  // has been found, so there was nothing for it to allow.
  "/services": "services",
  "/products": "products",
  "/finance": "finance",
  // The page reads /admin/order-refunds (finance admin) and resolves held
  // cancellations (orders admin); "finance" is the narrower of the two bands
  // and is what the money side of the page needs.
  "/refunds": "finance",
  // The administration screens: gated on the "admins" module, which only the
  // super admin and anyone explicitly granted admins.* holds.
  "/administrators": "admins",
  "/roles": "admins",
  "/payouts": "payouts",
  "/returns": "returns",
  "/reviews": "reviews",
  "/reports": "reviews",
  "/vouchers": "promotions",
  "/vouchers/full": "promotions",
  "/promo-banners": "promotions",
  "/merchandising-campaigns": "promotions",
  "/negotiations": "promotions",
  "/flash-sale-events": "promotions",
  "/promo-analytics": "promotions",
  "/orders": "orders",
  "/delivery-settings": "delivery",
  // The Delivery area (overview, deliveries, riders, fleets, zones).
  "/delivery": "delivery",
  // Rider payouts move money, so the payouts band decides (longest prefix wins).
  "/delivery/payouts": "payouts",
  "/guide-videos": "guides",
  // The Resources hub. Its Guided videos tab keeps the guides permission it
  // always had (longest prefix wins), so a role with guides but not resources
  // still reaches the mobile app's guide videos.
  "/resources": "resources",
  "/resources/guided-videos": "guides",
  "/support-chats": "support",
  "/notifications": "notifications",
  "/settings": "dashboard",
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
      /** Whether a named UI action (see `ADMIN_ACTIONS`) will be accepted by the API. */
      allows: (action: AdminAction) => actionDeniedReason(action, live.hasAny, !live.isUnknown) === null,
      /** Plain-language reason an action is unavailable, or null when allowed. */
      deniedReason: (action: AdminAction) => actionDeniedReason(action, live.hasAny, !live.isUnknown),
      roles: live.data?.roles ?? [],
      isLoadingPermissions: live.isLoading && live.isUnknown,
    };
  }, [adminUser?.adminPermission, live]);
}

import { ShieldOff } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import type { ReactNode } from "react";

import { ROUTE_FEATURES, useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useEffectivePermissions } from "@/hooks/useEffectivePermissions";
import { resolvePageTitle } from "@/utils/pageTitles";

/**
 * Refuses a route the signed-in administrator may not open.
 *
 * Rendered inside the shell rather than instead of it, so someone who follows
 * a stale link keeps their sidebar and can go somewhere useful. The previous
 * version replaced the whole dashboard with a bare page, which left no way out
 * but the browser's back button.
 *
 * This is presentation only. The API refuses the same request independently,
 * and that is the boundary that matters — this just avoids rendering a screen
 * that would be empty of data anyway.
 */
export function RouteGuard({ children }: { children: ReactNode }) {
  const { canAccessRoute } = useAdminPermissions();
  const { isUnknown, isLoading } = useEffectivePermissions();
  const location = useLocation();

  // Until the server has said what this person can do, showing a denial would
  // be a guess — and the fallback band is a duplicate of the real rules that
  // can disagree with them.
  if (isUnknown && isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span
          className="size-6 animate-spin rounded-full border-2 border-lineStrong border-t-ink2"
          role="status"
          aria-label="Checking your access"
        />
      </div>
    );
  }

  // "/" renders nothing but a redirect to the landing page this person can
  // open. It has no feature of its own, so checking it denied every admin who
  // signed in and showed "You don't have access to Dashboard" (STG-3).
  if (location.pathname === "/" || canAccessRoute(location.pathname)) {
    return <>{children}</>;
  }

  // Somewhere this person can actually go. Linking to the dashboard sent
  // admins without dashboard access straight back to this same page.
  const wayOut = Object.keys(ROUTE_FEATURES).find(
    (route) => route !== location.pathname && canAccessRoute(route),
  );

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-3 py-16 text-center">
      <span className="text-warning-text">
        <ShieldOff className="size-6" aria-hidden />
      </span>
      <p className="text-xs font-semibold text-textSubtle">
        Access restricted
      </p>
      <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">
        You don&apos;t have access to {resolvePageTitle(location.pathname)}
      </h1>
      <p className="text-sm text-textMuted">
        Your roles don&apos;t include this area. If you need it, ask a super admin to add the
        matching permission in Administrators.
      </p>
      {wayOut ? (
        <Link
          to={wayOut}
          className="mt-2 inline-flex h-9 items-center rounded-control border border-lineStrong bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surfaceMuted"
        >
          Go to {resolvePageTitle(wayOut)}
        </Link>
      ) : null}
    </div>
  );
}

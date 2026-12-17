import { Link, useLocation } from "react-router-dom";
import type { ReactNode } from "react";

import { NAV_GROUPS, resolvePageTitle } from "@/components/layout/navigation";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useEffectivePermissions } from "@/hooks/useEffectivePermissions";

/**
 * Refuses a route the signed-in administrator may not open.
 *
 * Rendered inside the shell rather than instead of it, so someone who follows
 * a stale link keeps their sidebar and can go somewhere useful.
 *
 * The redesign names this screen as a problem to fix — "Admins without a
 * permission see 'You don't have access' with no way forward" — so it says
 * which permission is missing, who can grant it, and what this account *can*
 * open, rather than stopping at the refusal.
 *
 * This is presentation only. The API refuses the same request independently,
 * and that is the boundary that matters.
 */
export function RouteGuard({ children }: { children: ReactNode }) {
  const { canAccessRoute, canAccess, level } = useAdminPermissions();
  const { isUnknown, isLoading } = useEffectivePermissions();
  const location = useLocation();

  // Until the server has said what this person can do, showing a denial would
  // be a guess — and the fallback band is a duplicate of the real rules that
  // can disagree with them.
  if (isUnknown && isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span
          className="size-6 animate-spin rounded-full border-2 border-accent border-t-transparent"
          role="status"
          aria-label="Checking your access"
        />
      </div>
    );
  }

  if (canAccessRoute(location.pathname)) {
    return <>{children}</>;
  }

  const pageName = resolvePageTitle(location.pathname);
  const openable = NAV_GROUPS.flatMap((group) => group.items)
    .filter((item) => canAccess(item.feature))
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-xl py-16">
      <p className="text-label text-textMuted">Access restricted</p>
      <h1 className="mt-2 text-h1 font-semibold text-textStrong">
        {pageName} isn&apos;t part of your access
      </h1>
      <p className="mt-2 text-section text-ink2">
        You&apos;re signed in as <span className="text-textStrong">{level.replace(/_/g, " ")}</span>,
        which doesn&apos;t include this area. A super admin can add it from Admins &amp; roles —
        they don&apos;t need to create you a new account.
      </p>

      {openable.length > 0 ? (
        <div className="mt-8 rounded-card border border-line bg-surface">
          <p className="border-b border-line px-4 py-3 text-section font-semibold text-textStrong">
            What you can open
          </p>
          <ul>
            {openable.map((item) => (
              <li key={item.to} className="border-b border-lineSoft last:border-b-0">
                <Link
                  to={item.to}
                  className="flex items-center justify-between px-4 py-2.5 text-body text-ink2 transition hover:bg-surfaceMuted hover:text-textStrong"
                >
                  <span>{item.label}</span>
                  <span aria-hidden className="text-textSubtle">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

import clsx from "clsx";
import { Suspense, useCallback, useEffect, useState } from "react";
import { NavLink, Navigate, Outlet, useLocation, useOutletContext } from "react-router-dom";

import { getDeliveryOverview, getPendingRiderPayoutCount, getRiderAlerts } from "@/api/deliveryAdminApi";
import { AdminPageSkeleton } from "@/components/admin/AdminShell";
import { DeliveryAccessNotice } from "@/components/delivery/DeliveryUi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { usePolling } from "@/hooks/usePolling";
import type { DeliveryOverview, RiderAlert } from "@/types/delivery";

/**
 * The Delivery area shell: one header, one row of tabs, the tab's content.
 *
 * The overview figures are loaded here rather than in the Overview tab so the
 * Riders tab can carry the "applications waiting" count wherever you are in
 * the area, and so switching tabs doesn't re-ask for them. Rider alerts are
 * here for the same reason: the tab count has to be right on every tab.
 */

export type DeliveryOutletContext = {
  overview: DeliveryOverview | null;
  overviewError: string | null;
  overviewLoading: boolean;
  refreshOverview: () => Promise<void>;
  /** Rider payouts waiting for a decision; null until known or without payouts access. */
  pendingPayouts: number | null;
  refreshPendingPayouts: () => Promise<void>;
  /** Riders in trouble, open ones first. Null until the first answer. */
  alerts: RiderAlert[] | null;
  alertsError: string | null;
  refreshAlerts: () => Promise<void>;
};

export function useDeliveryOutlet() {
  return useOutletContext<DeliveryOutletContext>();
}

const OVERVIEW_POLL_MS = 30_000;
/** Someone may be in danger, so this is asked more often than the figures. */
const ALERTS_POLL_MS = 10_000;

export function DeliveryLayout() {
  const { token } = useAdminAuth();
  const { pathname } = useLocation();
  const { can, canAccessRoute, deniedReason } = useAdminPermissions();
  const canView = can("delivery.view");
  // Rider payouts are money, so they follow the payouts permissions rather than
  // the delivery ones: finance can reach this tab without seeing deliveries.
  const canPayouts = canAccessRoute("/delivery/payouts");
  const onPayouts = pathname.startsWith("/delivery/payouts");
  const [pendingPayouts, setPendingPayouts] = useState<number | null>(null);
  const [overview, setOverview] = useState<DeliveryOverview | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [alerts, setAlerts] = useState<RiderAlert[] | null>(null);
  const [alertsError, setAlertsError] = useState<string | null>(null);

  const refreshOverview = useCallback(async () => {
    if (!token || !canView) return;
    try {
      setOverview(await getDeliveryOverview(token));
      setOverviewError(null);
    } catch (error) {
      setOverviewError(error instanceof Error ? error.message : "Couldn't load the delivery figures.");
    } finally {
      setOverviewLoading(false);
    }
  }, [canView, token]);

  const refreshPendingPayouts = useCallback(async () => {
    if (!token || !canPayouts) return;
    try {
      setPendingPayouts(await getPendingRiderPayoutCount(token));
    } catch {
      // Only a badge; the payouts tab shows its own error.
    }
  }, [canPayouts, token]);

  const refreshAlerts = useCallback(async () => {
    if (!token || !canView) return;
    try {
      setAlerts(await getRiderAlerts(token));
      setAlertsError(null);
    } catch (error) {
      setAlertsError(error instanceof Error ? error.message : "Couldn't load the rider alerts.");
    }
  }, [canView, token]);

  useEffect(() => {
    void refreshAlerts();
  }, [refreshAlerts]);

  useEffect(() => {
    void refreshOverview();
  }, [refreshOverview]);

  useEffect(() => {
    void refreshPendingPayouts();
  }, [refreshPendingPayouts]);

  usePolling(() => void refreshOverview(), OVERVIEW_POLL_MS, canView);
  usePolling(() => void refreshAlerts(), ALERTS_POLL_MS, canView);
  usePolling(() => void refreshPendingPayouts(), OVERVIEW_POLL_MS, canPayouts);

  const pending = overview?.pendingApplications ?? 0;
  const openAlerts = alerts?.filter((alert) => alert.isOpen) ?? [];
  const deliveryTabs = [
    { to: "/delivery/overview", label: "Overview" },
    {
      to: "/delivery/alerts",
      label: "Rider alerts",
      count: openAlerts.length || undefined,
      countLabel: "riders need help",
      urgent: openAlerts.some((alert) => alert.kind === "danger"),
    },
    { to: "/delivery/deliveries", label: "Deliveries", count: overview?.awaitingRider || undefined, countLabel: "waiting for a rider" },
    { to: "/delivery/trips", label: "Trips" },
    { to: "/delivery/riders", label: "Riders", count: pending || undefined, countLabel: "applications waiting" },
    { to: "/delivery/vendors", label: "Vendor fleets" },
    { to: "/delivery/zones", label: "Zones & pricing" },
  ];
  const payoutsTab = { to: "/delivery/payouts", label: "Rider payouts", count: pendingPayouts || undefined, countLabel: "payouts waiting" };
  const tabs: Array<{ to: string; label: string; count?: number; countLabel?: string; urgent?: boolean }> = [...(canView || !canPayouts ? deliveryTabs : []), ...(canPayouts ? [payoutsTab] : [])];
  const canSeeThisTab = onPayouts ? canPayouts : canView;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between" data-section="Delivery">
        <div className="min-w-0">
          <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">
            Delivery
          </h1>
          <p className="mt-1 max-w-[70ch] text-sm text-textMuted">
            Every delivery carried by ODOS riders or a store&apos;s own riders, the riders themselves, and what they are
            paid.
          </p>
        </div>
      </div>

      <nav
        aria-label="Delivery sections"
        className="relative no-scrollbar overflow-x-auto shadow-[inset_0_-1px_0_theme(colors.line)]"
      >
        <div className="flex min-w-max gap-5">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                clsx(
                  "inline-flex h-10 items-center gap-1.5 border-b-2 text-[13.5px] font-medium transition-colors max-sm:h-11",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30",
                  isActive ? "border-ink text-ink" : "border-transparent text-textMuted hover:text-ink",
                )
              }
            >
              {tab.label}
              {tab.count ? (
                <span
                  className={clsx(
                    "rounded-chip px-1.5 text-[12px] font-medium tabular-nums leading-5",
                    tab.urgent ? "bg-danger text-white" : "bg-accentSoft text-ink",
                  )}
                >
                  {tab.count > 99 ? "99+" : tab.count}
                  <span className="sr-only"> {tab.countLabel}</span>
                </span>
              ) : null}
            </NavLink>
          ))}
        </div>
      </nav>

      {canSeeThisTab ? (
        <Suspense fallback={<AdminPageSkeleton blocks={2} />}>
          <Outlet
            context={
              {
                overview,
                overviewError,
                overviewLoading,
                refreshOverview,
                pendingPayouts,
                refreshPendingPayouts,
                alerts,
                alertsError,
                refreshAlerts,
              } satisfies DeliveryOutletContext
            }
          />
        </Suspense>
      ) : (
        <DeliveryAccessNotice
          reason={
            onPayouts
              ? "Rider payouts need the View payouts permission."
              : deniedReason("deliveryView") ?? "You need the View deliveries permission."
          }
        />
      )}
    </div>
  );
}

export function DeliveryIndexRedirect() {
  const { can, canAccessRoute } = useAdminPermissions();
  // Someone who only handles money lands on the one tab they can use.
  const payoutsOnly = !can("delivery.view") && canAccessRoute("/delivery/payouts");
  return <Navigate to={payoutsOnly ? "/delivery/payouts" : "/delivery/overview"} replace />;
}

export default DeliveryLayout;

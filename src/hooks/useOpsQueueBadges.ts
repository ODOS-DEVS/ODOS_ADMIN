import { useCallback, useEffect, useState } from "react";

import { getDashboardOverview } from "@/api/dashboardApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import type { DashboardStats } from "@/types";
import { getStoredAdminPreferences } from "@/utils/adminPreferences";

export type OpsQueueBadges = {
  pendingOrders: number;
  pendingVendorApplications: number;
  pendingProducts: number;
  openReturnRequests: number;
  supportWaitingOnAdmin: number;
  pendingWithdrawals: number;
  pendingRiderPayouts: number;
  openReports: number;
  pendingFlashSaleNominations: number;
  pendingServiceApprovals: number;
};

const EMPTY: OpsQueueBadges = {
  pendingOrders: 0,
  pendingVendorApplications: 0,
  pendingProducts: 0,
  openReturnRequests: 0,
  supportWaitingOnAdmin: 0,
  pendingWithdrawals: 0,
  pendingRiderPayouts: 0,
  openReports: 0,
  pendingFlashSaleNominations: 0,
  pendingServiceApprovals: 0,
};

function fromStats(stats: DashboardStats): OpsQueueBadges {
  return {
    pendingOrders: stats.pendingOrders,
    pendingVendorApplications: stats.pendingVendorApplications,
    pendingProducts: stats.pendingProducts,
    openReturnRequests: stats.openReturnRequests,
    supportWaitingOnAdmin: stats.supportWaitingOnAdmin,
    pendingWithdrawals: stats.pendingWithdrawals,
    pendingRiderPayouts: 0,
    openReports: 0,
    pendingFlashSaleNominations: stats.pendingFlashSaleNominations,
    pendingServiceApprovals: stats.pendingServiceListings + stats.pendingServiceProviders,
  };
}

/**
 * Loaded on demand so the sidebar doesn't pull the whole Delivery API client
 * into the first bundle. A failure only hides the badge.
 */
async function loadPendingRiderPayouts(token: string): Promise<number> {
  try {
    const { getPendingRiderPayoutCount } = await import("@/api/deliveryAdminApi");
    return (await getPendingRiderPayoutCount(token)) ?? 0;
  } catch {
    return 0;
  }
}

async function loadOpenReports(token: string): Promise<number> {
  try {
    const { getOpenReportCount } = await import("@/api/reportsApi");
    return await getOpenReportCount(token);
  } catch {
    return 0;
  }
}

/** Lightweight queue counts for sidebar badges / topbar alerts. */
export function useOpsQueueBadges() {
  const { token } = useAdminAuth();
  const { canAccessRoute } = useAdminPermissions();
  // Only ask for rider payouts when this admin may see them, so nobody else
  // collects a 403 every minute.
  const canRiderPayouts = canAccessRoute("/delivery/payouts");
  const canReports = canAccessRoute("/reports/full");
  const [badges, setBadges] = useState<OpsQueueBadges>(EMPTY);

  const refresh = useCallback(async () => {
    if (!token) {
      setBadges(EMPTY);
      return;
    }
    try {
      const [payload, riderPayouts, openReports] = await Promise.all([
        getDashboardOverview(token),
        canRiderPayouts ? loadPendingRiderPayouts(token) : Promise.resolve(0),
        canReports ? loadOpenReports(token) : Promise.resolve(0),
      ]);
      const prefs = getStoredAdminPreferences();
      const next = fromStats(payload.stats);
      next.pendingRiderPayouts = riderPayouts;
      next.openReports = openReports;
      if (!prefs.orderAlerts) {
        next.pendingOrders = 0;
      }
      if (!prefs.vendorAlerts) {
        next.pendingVendorApplications = 0;
        next.pendingWithdrawals = 0;
        next.pendingRiderPayouts = 0;
      }
      setBadges(next);
    } catch {
      // Non-fatal — badges stay at last known / empty.
    }
  }, [canReports, canRiderPayouts, token]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(id);
  }, [refresh]);

  return { badges, refresh };
}

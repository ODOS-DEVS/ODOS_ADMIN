import { useCallback, useEffect, useState } from "react";

import { getDashboardOverview } from "@/api/dashboardApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { DashboardStats } from "@/types";
import { getStoredAdminPreferences } from "@/utils/adminPreferences";

export type OpsQueueBadges = {
  pendingOrders: number;
  pendingVendorApplications: number;
  pendingProducts: number;
  openReturnRequests: number;
  supportWaitingOnAdmin: number;
  pendingWithdrawals: number;
  /**
   * What the Review queue holds, which is the sum of its five tabs.
   *
   * The Figma frame shows 79 here, carried over from the dashboard's "79
   * things are waiting on an admin" — but that total includes 21 low-stock
   * products, and low stock is not something you review. A badge that
   * promises 79 and opens on 58 is the kind of number the redesign is meant
   * to stop printing, so this counts the tabs it actually links to.
   */
  reviewQueueTotal: number;
};

/** Totals rather than work waiting: how big a thing is, not how late it is. */
export type OpsCounts = {
  totalProducts: number;
};

const EMPTY: OpsQueueBadges = {
  pendingOrders: 0,
  pendingVendorApplications: 0,
  pendingProducts: 0,
  openReturnRequests: 0,
  supportWaitingOnAdmin: 0,
  pendingWithdrawals: 0,
  reviewQueueTotal: 0,
};

const EMPTY_COUNTS: OpsCounts = { totalProducts: 0 };

function fromStats(stats: DashboardStats): OpsQueueBadges {
  return {
    pendingOrders: stats.pendingOrders,
    pendingVendorApplications: stats.pendingVendorApplications,
    pendingProducts: stats.pendingProducts,
    openReturnRequests: stats.openReturnRequests,
    supportWaitingOnAdmin: stats.supportWaitingOnAdmin,
    pendingWithdrawals: stats.pendingWithdrawals,
    reviewQueueTotal:
      stats.pendingProducts +
      stats.pendingVendorApplications +
      stats.supportWaitingOnAdmin +
      stats.pendingWithdrawals +
      stats.openReturnRequests,
  };
}

/** Lightweight queue counts for the sidebar and the review queue's tabs. */
export function useOpsQueueBadges() {
  const { token } = useAdminAuth();
  const [badges, setBadges] = useState<OpsQueueBadges>(EMPTY);
  const [counts, setCounts] = useState<OpsCounts>(EMPTY_COUNTS);

  const refresh = useCallback(async () => {
    if (!token) {
      setBadges(EMPTY);
      setCounts(EMPTY_COUNTS);
      return;
    }
    try {
      const payload = await getDashboardOverview(token);
      const prefs = getStoredAdminPreferences();
      const next = fromStats(payload.stats);
      if (!prefs.orderAlerts) {
        next.pendingOrders = 0;
      }
      if (!prefs.vendorAlerts) {
        next.pendingVendorApplications = 0;
        next.pendingWithdrawals = 0;
      }
      setBadges(next);
      setCounts({ totalProducts: payload.stats.totalProducts });
    } catch {
      // Non-fatal — badges stay at last known / empty.
    }
  }, [token]);

  useEffect(() => {
    void refresh();
    const id = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(id);
  }, [refresh]);

  return { badges, counts, refresh };
}

/**
 * Legacy URL → canonical URL.
 *
 * The console grew two pages for most things: a first-generation `/orders` and
 * a second-generation `/orders/full` that replaced it. Twenty concepts had
 * both, the sidebar linked to a mix of the two, and the pair drifted apart.
 * The redesign has one screen per concept, so there is now one URL per
 * concept, and everything that used to be a destination redirects to it.
 *
 * Nothing 404s: every path the console has ever linked to resolves, so
 * bookmarks, emailed links and the browser's history keep working. The `$1`
 * carries a record id through, which is what makes a stale link to one order
 * land on that order rather than on the list.
 *
 * Order matters — the first match wins, so the longest patterns come first.
 */
const ALIASES: Array<[RegExp, string]> = [
  // People — "Users" became "Customers", which is what they are.
  [/^\/users\/full\/(.+)$/, "/customers/$1"],
  [/^\/users(?:\/full)?$/, "/customers"],

  // The review queue absorbs vendor applications as a tab.
  [/^\/vendor-applications(?:\/full)?\/(.+)$/, "/review-queue/vendor-applications/$1"],
  [/^\/vendor-applications(?:\/full)?$/, "/review-queue/vendor-applications"],

  [/^\/vendors\/full\/(.+)$/, "/vendors/$1"],
  [/^\/vendors\/full$/, "/vendors"],

  [/^\/stores\/full\/(.+)$/, "/stores/$1"],
  [/^\/stores\/full$/, "/stores"],

  // Markets join Categories as a tab.
  [/^\/markets(?:\/full)?$/, "/categories/markets"],
  [/^\/categories\/full\/(.+)$/, "/categories/$1"],
  [/^\/categories\/full$/, "/categories"],

  [/^\/products\/full\/new$/, "/products/new"],
  [/^\/products\/full\/(.+)$/, "/products/$1"],
  [/^\/products(?:\/full)?$/, "/products"],

  [/^\/orders\/full\/(.+)$/, "/orders/$1"],
  [/^\/orders\/full$/, "/orders"],

  [/^\/finance\/full$/, "/finance"],
  [/^\/payouts\/full\/(.+)$/, "/payouts/$1"],
  [/^\/payouts\/full$/, "/payouts"],

  // Returns are the request side of the same money story as refunds.
  [/^\/returns(?:\/full)?\/(.+)$/, "/refunds/returns/$1"],
  [/^\/returns(?:\/full)?$/, "/refunds/returns"],
  [/^\/refunds\/full$/, "/refunds"],

  [/^\/reviews\/full\/(.+)$/, "/reviews/$1"],
  [/^\/reviews\/full$/, "/reviews"],

  // Growth: vouchers, banners, campaigns and their performance report were
  // four sidebar entries for one job.
  [/^\/vouchers\/full\/(.+)$/, "/vouchers/$1"],
  [/^\/vouchers\/full$/, "/vouchers"],
  [/^\/promo-banners(?:\/full)?\/new$/, "/vouchers/banners/new"],
  [/^\/promo-banners(?:\/full)?\/(.+)$/, "/vouchers/banners/$1"],
  [/^\/promo-banners(?:\/full)?$/, "/vouchers/banners"],
  [/^\/merchandising-campaigns(?:\/full)?$/, "/vouchers/campaigns"],
  [/^\/promo-analytics(?:\/full)?$/, "/vouchers/performance"],
  [/^\/flash-sale-events(?:\/full)?$/, "/flash-sales"],
  [/^\/negotiations\/full$/, "/negotiations"],

  // Support
  [/^\/support-chats(?:\/full)?\/(.+)$/, "/inbox/$1"],
  [/^\/support-chats(?:\/full)?$/, "/inbox"],
  [/^\/notifications\/full$/, "/notifications"],

  // Settings
  [/^\/delivery-settings$/, "/delivery"],
  [/^\/guide-videos$/, "/settings/guides"],
  [/^\/administrators(?:\/full)?$/, "/admins"],
  [/^\/roles(?:\/full)?$/, "/admins/roles"],

  [/^\/analytics\/full$/, "/analytics"],
  [/^\/analytics-dashboard$/, "/analytics/advanced"],
  [/^\/services\/full$/, "/services"],
];

/** The canonical path for a legacy one, or null if it is already canonical. */
export function resolveAlias(pathname: string): string | null {
  for (const [pattern, replacement] of ALIASES) {
    if (pattern.test(pathname)) {
      return pathname.replace(pattern, replacement);
    }
  }
  return null;
}

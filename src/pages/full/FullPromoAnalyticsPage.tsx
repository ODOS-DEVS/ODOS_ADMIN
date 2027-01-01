import { BarChart3, Loader2, MousePointerClick, Percent, Ticket } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  getPromoAnalyticsLeaderboard,
  getPromoAnalyticsOverview,
  getPromoAnalyticsTimeseries,
  type PromoAnalyticsLeaderboard,
  type PromoAnalyticsLeaderboardItem,
  type PromoAnalyticsOverview,
  type PromoAnalyticsTimeseries,
  type PromoEntityType,
} from "@/api/promoAnalyticsApi";
import { AdminPageIntro } from "@/components/admin/PageIntro";
import { AnalyticsSkeleton } from "@/components/analytics/AnalyticsUi";
import { UpdatingRegion } from "@/components/charts/ChartCard";
import { MiniBarTrend } from "@/components/analytics/MarketplaceAnalyticsUi";
import { DataTable } from "@/components/tables/DataTable";
import { ErrorState } from "@/components/ui/ErrorState";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { formatCurrency } from "@/utils/format";

/**
 * How the marketplace's promotions are performing.
 *
 * The funnel is impression → click → conversion, reported per promo surface
 * (merchandising campaigns, vouchers, home banners). Vouchers additionally show
 * real money, because a voucher redemption records the discount actually given
 * — campaigns and banners have no equivalent figure.
 */

const ENTITY_TABS: Array<{ value: PromoEntityType; label: string }> = [
  { value: "campaign", label: "Campaigns" },
  { value: "voucher", label: "Vouchers" },
  { value: "banner", label: "Banners" },
];

const RANGES = [7, 30, 90] as const;

type PromoAnalyticsState = {
  overview: PromoAnalyticsOverview;
  timeseries: PromoAnalyticsTimeseries;
  leaderboard: PromoAnalyticsLeaderboard;
};

/** Rates arrive from the API already scaled to percent — never multiply again. */
function formatPercent(value: number) {
  return `${value.toFixed(1)}%`;
}

export function FullPromoAnalyticsPage() {
  const { token } = useAdminAuth();
  const [entityType, setEntityType] = useState<PromoEntityType>("campaign");
  const [days, setDays] = useState<number>(30);
  const [state, setState] = useState<PromoAnalyticsState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const ticket = useRef(0);

  // Switching the period or channel keeps the current figures on screen,
  // dimmed, until the new ones arrive; only the first visit shows a skeleton.
  const load = useCallback(async () => {
    if (!token) return;
    const current = ++ticket.current;
    setIsLoading(true);
    setError(null);
    try {
      const [overview, timeseries, leaderboard] = await Promise.all([
        getPromoAnalyticsOverview(token, { days }),
        getPromoAnalyticsTimeseries(token, { entityType, days }),
        getPromoAnalyticsLeaderboard(token, { entityType, days, limit: 10 }),
      ]);
      if (current !== ticket.current) return;
      setState({ overview, timeseries, leaderboard });
    } catch (err) {
      if (current !== ticket.current) return;
      setError(err instanceof Error ? err.message : "Failed to load promo analytics");
    } finally {
      if (current === ticket.current) setIsLoading(false);
    }
  }, [days, entityType, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const channel = useMemo(
    () => state?.overview.channels.find((item) => item.entityType === entityType),
    [entityType, state],
  );

  const trendBars = useMemo(() => {
    if (!state) return [];
    // A 90-day window is far too many bars to read, so show the tail.
    const points = state.timeseries.data.slice(-30);
    return points.map((point) => ({
      label: point.date.slice(5),
      value: point.impressions,
    }));
  }, [state]);

  const columns = useMemo(
    () => [
      {
        key: "name",
        header: "Promotion",
        render: (row: PromoAnalyticsLeaderboardItem) => (
          <span className="font-medium">{row.entityLabel}</span>
        ),
      },
      {
        key: "impressions",
        header: "Views",
        render: (row: PromoAnalyticsLeaderboardItem) => row.impressions.toLocaleString(),
      },
      {
        key: "clicks",
        header: "Clicks",
        render: (row: PromoAnalyticsLeaderboardItem) => row.clicks.toLocaleString(),
      },
      {
        key: "conversions",
        header: "Used",
        render: (row: PromoAnalyticsLeaderboardItem) => row.conversions.toLocaleString(),
      },
      {
        key: "ctr",
        header: "Click rate",
        render: (row: PromoAnalyticsLeaderboardItem) => formatPercent(row.clickThroughRate),
      },
      {
        key: "cvr",
        header: "Use rate",
        render: (row: PromoAnalyticsLeaderboardItem) => formatPercent(row.conversionRate),
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-5">
      <AdminPageIntro
        eyebrow="Promotions"
        title="Promo performance"
        description="Views, clicks and redemptions across campaigns, vouchers and banners."
        meta={state ? `Last ${state.overview.days} days` : undefined}
      />

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div role="group" aria-label="Promotion type" className="flex flex-wrap gap-2">
          {ENTITY_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              aria-pressed={entityType === tab.value}
              onClick={() => setEntityType(tab.value)}
              className={`inline-flex h-9 items-center rounded-control border px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 max-sm:h-11 ${
                entityType === tab.value
                  ? "border-navSelected bg-navSelected font-medium text-ink"
                  : "border-line text-textMuted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Date range" className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 text-sm text-textMuted">
            {isLoading && state ? <Loader2 className="size-3.5 animate-spin" aria-label="Updating" /> : null}
            Last
          </span>
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={days === range}
              aria-label={`${range} days`}
              onClick={() => setDays(range)}
              className={`inline-flex h-9 min-w-11 items-center justify-center rounded-full border px-3 text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 max-sm:h-11 ${
                days === range
                  ? "border-navSelected bg-navSelected font-medium text-ink"
                  : "border-line text-textMuted hover:text-ink"
              }`}
            >
              {range}d
            </button>
          ))}
        </div>
      </div>

      {isLoading && !state ? (
        <AnalyticsSkeleton />
      ) : error && !state ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : state ? (
        <UpdatingRegion busy={isLoading} className="flex flex-col gap-5">
          {error ? (
            <p role="alert" className="text-[13px] text-danger-text">
              {error}.{" "}
              <button type="button" onClick={() => void load()} className="underline underline-offset-4">
                Try again
              </button>
            </p>
          ) : null}
          <div className="kpi-strip">
            <StatCard
              label="Views"
              value={(channel?.impressions ?? 0).toLocaleString()}
              icon={BarChart3}
              animationDelay={60}
            />
            <StatCard
              label="Clicks"
              value={(channel?.clicks ?? 0).toLocaleString()}
              hint={`${formatPercent(channel?.clickThroughRate ?? 0)} click rate`}
              icon={MousePointerClick}
              tone="info"
              animationDelay={110}
            />
            <StatCard
              label="Used"
              value={(channel?.conversions ?? 0).toLocaleString()}
              hint={`${formatPercent(channel?.conversionRate ?? 0)} of clicks`}
              icon={Percent}
              tone="success"
              animationDelay={160}
            />
            <StatCard
              label="Discount given"
              value={formatCurrency(state.overview.totalDiscountGiven)}
              hint={`${state.overview.totalRedemptions.toLocaleString()} voucher redemptions`}
              icon={Ticket}
              animationDelay={210}
            />
          </div>

          <SectionCard
            title="Daily views"
            description={`Impressions per day for ${
              ENTITY_TABS.find((tab) => tab.value === entityType)?.label.toLowerCase()
            }. Days with no activity are shown as zero.`}
          >
            {trendBars.length > 0 ? (
              <MiniBarTrend title="Impressions" bars={trendBars} />
            ) : (
              <p className="text-sm text-muted">No activity recorded in this window.</p>
            )}
          </SectionCard>

          <SectionCard
            title={`Top ${ENTITY_TABS.find((tab) => tab.value === entityType)?.label.toLowerCase()}`}
            description="Ranked by redemptions, then by clicks."
          >
            {state.leaderboard.items.length > 0 ? (
              <DataTable
                columns={columns}
                data={state.leaderboard.items}
                keyExtractor={(row) => row.entityId}
                compact
              />
            ) : (
              <p className="text-sm text-muted">
                Nothing tracked yet. Figures appear once shoppers see and tap these promotions in
                the app.
              </p>
            )}
          </SectionCard>
        </UpdatingRegion>
      ) : null}
    </div>
  );
}

export default FullPromoAnalyticsPage;

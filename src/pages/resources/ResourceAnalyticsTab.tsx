import { BarChart3, Bookmark, Eye, PlayCircle, ThumbsUp, Users } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  describeResourceError,
  getResourceAnalytics,
  isNotDeployed,
  type AnalyticsDays,
} from "@/api/resourcesApi";
import { ChartCard, ChartEmpty, ChartLegend, RangeControl, UpdatingRegion } from "@/components/charts/ChartCard";
import { RankedBars } from "@/components/charts/RankedBars";
import { TrendChart } from "@/components/charts/TrendChart";
import { colorAt } from "@/components/charts/chartPalette";
import { AdminPageSkeleton } from "@/components/admin/AdminShell";
import { MetricStat } from "@/components/directory/MetricStat";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useResourceAccess } from "@/hooks/useResourceAccess";
import type { ResourceAnalytics } from "@/types/resources";
import { audienceLabel, kindLabel } from "@/utils/resources/resourceMeta";

const RANGE_OPTIONS: Array<{ value: AnalyticsDays; label: string }> = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const count = (value: number) => new Intl.NumberFormat("en-GH").format(Math.round(value));
const percent = (value: number | null) => (value === null || !Number.isFinite(value) ? "—" : `${Math.round(value * 100)}%`);
const shortDay = (value: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(`${value.slice(0, 10)}T00:00:00`));

/**
 * How Resources is used: what people read and watch, what they find helpful,
 * and what they searched for and didn't find. Aggregates only — no one's
 * personal history is shown here.
 *
 * Changing the period refreshes only the figures below the control; the
 * previous figures stay on screen, dimmed, until the new ones arrive.
 */
export function ResourceAnalyticsTab() {
  const { token } = useAdminAuth();
  const navigate = useNavigate();
  const { canManage } = useResourceAccess();
  const [days, setDays] = useState<AnalyticsDays>(30);
  const [data, setData] = useState<ResourceAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notDeployed, setNotDeployed] = useState(false);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    if (!token) return;
    const request = ++requestRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const result = await getResourceAnalytics(token, days);
      if (request === requestRef.current) setData(result);
    } catch (loadError) {
      if (request !== requestRef.current) return;
      if (isNotDeployed(loadError)) setNotDeployed(true);
      else setError(describeResourceError(loadError, "Couldn't load Resources analytics."));
    } finally {
      if (request === requestRef.current) setIsLoading(false);
    }
  }, [token, days]);

  useEffect(() => {
    void load();
  }, [load]);

  if (notDeployed) {
    return (
      <section className="rounded-card border border-line bg-surface">
        <EmptyState title="Resources isn't switched on for this server yet" description="Analytics appear here once the Resources API is deployed and people start visiting the hub." />
      </section>
    );
  }
  if (!data && isLoading) return <AdminPageSkeleton blocks={3} />;
  if (!data && error) return <ErrorState description={error} onRetry={() => void load()} />;
  if (!data) return null;

  const { totals } = data;
  const completionRate = totals.plays > 0 ? totals.completions / totals.plays : null;
  const votes = totals.helpful + totals.notHelpful;
  const helpfulRate = votes > 0 ? totals.helpful / votes : null;
  const hasActivity = totals.views > 0 || totals.plays > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-line bg-surface px-4 py-2.5">
        <span className="text-[13.5px] font-medium text-ink">Period</span>
        <RangeControl
          ariaLabel="Period for Resources analytics"
          options={RANGE_OPTIONS.map((option) => ({ ...option, label: `Last ${option.label}` }))}
          value={days}
          onChange={setDays}
          pending={isLoading}
        />
        {error ? (
          <span className="text-[12.5px] text-danger-text">
            Couldn't refresh — showing the previous figures.{" "}
            <button type="button" className="underline" onClick={() => void load()}>
              Try again
            </button>
          </span>
        ) : (
          <span className="ml-auto text-[12.5px] text-textMuted">Views count once per person per day.</span>
        )}
      </div>

      <UpdatingRegion busy={isLoading} className="space-y-4">
        <div className="kpi-strip">
          <MetricStat label="Views" value={count(totals.views)} icon={Eye} caption={`${count(totals.uniqueViewers)} people`} />
          <MetricStat label="Unique viewers" value={count(totals.uniqueViewers)} icon={Users} caption="Signed in or not" />
          <MetricStat label="Video plays" value={count(totals.plays)} icon={PlayCircle} caption={`${percent(completionRate)} watched to the end`} />
          <MetricStat label="Found helpful" value={percent(helpfulRate)} icon={ThumbsUp} caption={votes ? `${count(votes)} votes` : "No votes yet"} />
          <MetricStat label="Saved" value={count(totals.bookmarks)} icon={Bookmark} caption="Bookmarks added" />
        </div>

        <ChartCard
          title="Views and plays"
          description={`Per day, last ${days} days.`}
          legend={
            <ChartLegend
              items={[
                { label: "Views", color: colorAt(0) },
                { label: "Video plays", color: colorAt(1) },
              ]}
            />
          }
        >
          <TrendChart
            data={data.daily}
            series={[
              { key: "views", label: "Views", colorIndex: 0 },
              { key: "plays", label: "Video plays", colorIndex: 1 },
            ]}
            xKey="date"
            formatValue={count}
            formatX={shortDay}
            fillDays={days}
            integer
            emptyMessage="No one has opened a resource in this period yet."
          />
        </ChartCard>

        <ChartCard title="Top resources" description="Most viewed in this period.">
          {data.topResources.length === 0 ? (
            <ChartEmpty message="Nothing viewed in this period yet." />
          ) : (
            <div className="relative overflow-x-auto px-2">
              <table className="w-full min-w-[36rem] text-[13.5px]">
                <thead>
                  <tr className="border-b border-lineSoft text-left text-[12.5px] text-textMuted">
                    <th className="py-2 pr-3 font-medium">Resource</th>
                    <th className="py-2 pr-3 text-right font-medium">Views</th>
                    <th className="py-2 pr-3 text-right font-medium">Plays</th>
                    <th className="py-2 pr-3 text-right font-medium">Watched to end</th>
                    <th className="py-2 text-right font-medium">Helpful</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topResources.map((row) => (
                    <tr key={row.id} className="border-b border-lineSoft last:border-0">
                      <td className="py-2 pr-3">
                        <Link to={`/resources/${row.id}/edit`} className="font-medium text-ink hover:underline">
                          {row.title}
                        </Link>
                        <span className="ml-2 text-[12.5px] text-textMuted">{kindLabel(row.kind)}</span>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-ink">{count(row.views)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-ink">{row.kind === "video" || row.plays ? count(row.plays) : "—"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-ink">{row.plays ? percent(row.completionRate) : "—"}</td>
                      <td className="py-2 text-right tabular-nums text-ink">{percent(row.helpfulRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ChartCard>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard title="By category" description="Views">
            <RankedBars
              rows={data.byCategory.map((row) => ({ id: row.title, label: row.title, value: row.views, valueLabel: count(row.views) }))}
              emptyMessage="No views yet."
            />
          </ChartCard>
          <ChartCard title="By type" description="Views">
            <RankedBars
              rows={data.byKind.map((row) => ({ id: row.kind, label: kindLabel(row.kind), value: row.views, valueLabel: count(row.views) }))}
              emptyMessage="No views yet."
            />
          </ChartCard>
          <ChartCard title="By audience" description="Views, by who the visitor is">
            <RankedBars
              rows={data.byAudience.map((row) => ({
                id: row.audience,
                label: audienceLabel(row.audience),
                value: row.views,
                valueLabel: count(row.views),
              }))}
              emptyMessage="No views yet."
            />
          </ChartCard>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard
            title="Searches that found nothing"
            description="What people looked for and didn't find — the clearest list of what to write next."
          >
            {data.zeroResultSearches.length === 0 ? (
              <ChartEmpty message={hasActivity ? "Every search found something in this period." : "No searches yet."} />
            ) : (
              <ul className="divide-y divide-lineSoft px-2">
                {data.zeroResultSearches.map((row) => (
                  <li key={row.term} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">“{row.term}”</span>
                    <span className="shrink-0 text-[12.5px] tabular-nums text-textMuted">{count(row.count)}×</span>
                    {canManage ? (
                      <button
                        type="button"
                        onClick={() => navigate(`/resources/new?${new URLSearchParams({ title: row.term }).toString()}`)}
                        className="max-sm:min-h-10 shrink-0 rounded-control px-2 py-1 text-[12.5px] font-medium text-ink2 hover:bg-navHover hover:text-ink"
                      >
                        Write it
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </ChartCard>

          <ChartCard title="Least helpful" description="More “not helpful” votes than most — worth a rewrite.">
            {data.lowHelpful.length === 0 ? (
              <ChartEmpty message="Nothing stands out as unhelpful." />
            ) : (
              <ul className="divide-y divide-lineSoft px-2">
                {data.lowHelpful.map((row) => {
                  const total = row.helpful + row.notHelpful;
                  return (
                    <li key={row.id} className="flex items-center gap-3 py-2">
                      <Link to={`/resources/${row.id}/edit`} className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink hover:underline">
                        {row.title}
                      </Link>
                      <span className="shrink-0 text-[12.5px] tabular-nums text-textMuted">
                        {percent(total ? row.helpful / total : null)} helpful of {count(total)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </ChartCard>
        </div>

        {!hasActivity ? (
          <p className="flex items-center gap-2 text-[12.5px] text-textMuted">
            <BarChart3 className="size-3.5" aria-hidden /> Figures appear as people use the Resources hub on the website.
          </p>
        ) : null}
      </UpdatingRegion>
    </div>
  );
}

export default ResourceAnalyticsTab;

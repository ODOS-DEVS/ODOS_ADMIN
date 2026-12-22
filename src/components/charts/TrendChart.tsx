import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ChartEmpty } from "@/components/charts/ChartCard";
import { CHART_INK, colorAt } from "@/components/charts/chartPalette";

export type TrendSeries = {
  key: string;
  label: string;
  /** Index into the fixed categorical order. */
  colorIndex: number;
};

type TrendPoint = Record<string, string | number>;

function isoDay(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Lays the points on the full window, one per day ending today, with zeros
 * for days the API did not return. Two data points must not read as a trend.
 */
function fillDailyWindow(data: TrendPoint[], xKey: string, days: number, keys: string[]) {
  const byDay = new Map<string, TrendPoint>();
  for (const point of data) {
    const raw = String(point[xKey] ?? "");
    if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) return data; // not daily ISO data: leave as is
    byDay.set(raw.slice(0, 10), point);
  }
  const today = new Date();
  const filled: TrendPoint[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const key = isoDay(day);
    const existing = byDay.get(key);
    const point: TrendPoint = { ...(existing ?? {}), [xKey]: key };
    for (const seriesKey of keys) point[seriesKey] = Number(existing?.[seriesKey] ?? 0);
    filled.push(point);
  }
  return filled;
}

/**
 * Change over time, one or more series, sharing a single y-axis.
 *
 * Deliberately never a dual axis: two y-scales let you pick a zoom that makes
 * any two lines cross wherever you like, so the crossing stops meaning
 * anything. Series of different magnitude belong in separate charts — every
 * series drawn here is in the same unit.
 */
export function TrendChart({
  data,
  series,
  xKey,
  formatValue,
  formatTick,
  formatX,
  height = 260,
  emptyMessage = "No activity in this period.",
  variant = "bars",
  fillDays,
  integer = false,
}: {
  data: TrendPoint[];
  series: TrendSeries[];
  xKey: string;
  formatValue: (value: number) => string;
  /** Shorter form for axis ticks; falls back to formatValue. */
  formatTick?: (value: number) => string;
  formatX?: (value: string) => string;
  height?: number;
  emptyMessage?: string;
  /** Daily bars (default) for per-day quantities; "area" for continuous values. */
  variant?: "bars" | "area";
  /** Zero-fill a daily series across this many days ending today. */
  fillDays?: number;
  /** Counts: whole-number ticks only. */
  integer?: boolean;
}) {
  const hasValues = data.some((point) =>
    series.some((entry) => Number(point[entry.key] ?? 0) !== 0),
  );

  if (data.length === 0 || !hasValues) {
    return <ChartEmpty message={emptyMessage} />;
  }
  const points = fillDays
    ? fillDailyWindow(data, xKey, fillDays, series.map((entry) => entry.key))
    : data;

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 8, right: 12, bottom: 4, left: 8 }} barCategoryGap="22%">
          {/* Horizontal rules only, and in the lightest ink that still reads —
              vertical rules would compete with the crosshair. */}
          <CartesianGrid stroke={CHART_INK.grid} vertical={false} />

          <XAxis
            dataKey={xKey}
            tickFormatter={formatX}
            tick={{ fill: CHART_INK.label, fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: CHART_INK.axis }}
            minTickGap={24}
          />
          <YAxis
            allowDecimals={!integer}
            tickFormatter={(value: number) => (formatTick ?? formatValue)(value)}
            tick={{ fill: CHART_INK.label, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={formatTick ? 60 : 72}
          />

          <Tooltip
            cursor={variant === "bars" ? { fill: CHART_INK.grid } : { stroke: CHART_INK.axis, strokeWidth: 1 }}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              return (
                <div className="rounded-card bg-surface px-3 py-2 shadow-overlay">
                  <p className="text-[12.5px] text-textMuted">
                    {formatX ? formatX(String(label)) : String(label)}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {payload.map((item) => (
                      <li key={String(item.dataKey)} className="flex items-center gap-2">
                        <span
                          className="size-2 shrink-0 rounded-[2px]"
                          style={{ backgroundColor: item.color }}
                          aria-hidden
                        />
                        <span className="text-[13px] text-ink2">
                          {series.find((entry) => entry.key === item.dataKey)?.label ??
                            String(item.dataKey)}
                        </span>
                        <span className="ml-auto pl-3 text-[13px] font-medium tabular-nums text-ink">
                          {formatValue(Number(item.value ?? 0))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            }}
          />

          {series.map((entry) =>
            variant === "bars" ? (
              <Bar
                key={entry.key}
                isAnimationActive={false}
                dataKey={entry.key}
                fill={colorAt(entry.colorIndex)}
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            ) : (
            <Area
              key={entry.key}
              // No mount animation: these plots appear only after a network
              // round-trip, and a further second of growing-in adds latency to
              // something the operator is already waiting on.
              isAnimationActive={false}
              type="monotone"
              dataKey={entry.key}
              stroke={colorAt(entry.colorIndex)}
              strokeWidth={2}
              fill={colorAt(entry.colorIndex)}
              fillOpacity={0.08}
              // A dot per point turns a 90-day series into noise; the active dot
              // still appears under the crosshair.
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_INK.surface }}
            />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

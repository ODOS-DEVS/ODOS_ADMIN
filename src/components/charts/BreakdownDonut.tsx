import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { ChartEmpty } from "@/components/charts/ChartCard";
import { CHART_INK } from "@/components/charts/chartPalette";

export type BreakdownRow = { label: string; value: number; color: string };

/**
 * A share-of-total breakdown: donut plus the numbers beside it.
 *
 * The table is not decoration. Three of the six categorical hues sit under 3:1
 * against white — fine for a filled mark, not enough to carry meaning alone —
 * so the written label and value are what make the chart readable for someone
 * who cannot separate two of the wedges. It also gives the exact figures, which
 * no one can read off an arc.
 */
export function BreakdownDonut({
  rows,
  formatValue,
  height = 200,
  centerLabel,
  emptyMessage = "Nothing to break down yet.",
  labelHeader = "Category",
}: {
  rows: BreakdownRow[];
  /** Heading for the label column of the legend table. */
  labelHeader?: string;
  formatValue: (value: number) => string;
  height?: number;
  centerLabel?: { value: string; caption: string };
  emptyMessage?: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  if (rows.length === 0 || total <= 0) {
    return <ChartEmpty message={emptyMessage} />;
  }

  const share = (value: number) => (total > 0 ? (value / total) * 100 : 0);

  // One non-zero part is not a breakdown: say it in a line instead of a ring.
  const nonZero = rows.filter((row) => row.value > 0);
  if (nonZero.length === 1) {
    const only = nonZero[0];
    return (
      <div className="flex min-h-32 flex-col justify-center px-2">
        <p className="figure text-[26px] font-semibold leading-[30px] text-ink">{formatValue(only.value)}</p>
        <p className="mt-1 flex items-center gap-2 text-[13.5px] text-ink2">
          <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: only.color }} aria-hidden />
          All of it is {only.label.toLowerCase()}
          {centerLabel ? <span className="text-textMuted">({centerLabel.caption.toLowerCase()})</span> : null}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-2">
      <div className="relative mx-auto shrink-0" style={{ height, width: height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              // See TrendChart: charts render at their final geometry.
              isAnimationActive={false}
              data={rows}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="100%"
              // A 2px gap of surface between wedges keeps two similar hues from
              // reading as one continuous block.
              paddingAngle={2}
              stroke={CHART_INK.surface}
              strokeWidth={2}
            >
              {rows.map((row) => (
                <Cell key={row.label} fill={row.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as BreakdownRow;
                return (
                  <div className="rounded-card bg-surface px-3 py-2 shadow-overlay">
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: row.color }}
                        aria-hidden
                      />
                      <span className="text-[12.5px] text-textMuted">{row.label}</span>
                    </div>
                    <p className="mt-1 text-[13px] font-medium tabular-nums text-ink">
                      {formatValue(row.value)}
                      <span className="ml-1.5 text-xs font-normal text-textMuted">
                        {share(row.value).toFixed(1)}%
                      </span>
                    </p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        {centerLabel ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="figure text-xl font-semibold text-ink">
              {centerLabel.value}
            </span>
            <span className="text-[12.5px] text-textMuted">{centerLabel.caption}</span>
          </div>
        ) : null}
      </div>

      <div className="relative min-w-0 overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-line">
              <th className="pb-1.5 text-left text-[12.5px] font-medium text-textMuted">
                {labelHeader}
              </th>
              <th className="whitespace-nowrap pb-1.5 pl-3 text-right text-[12.5px] font-medium text-textMuted">
                Value
              </th>
              <th className="whitespace-nowrap pb-1.5 pl-3 text-right text-[12.5px] font-medium text-textMuted">
                Share
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-lineSoft last:border-b-0">
                <td className="py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: row.color }}
                      aria-hidden
                    />
                    <span className="truncate text-[13.5px] text-ink">{row.label}</span>
                  </span>
                </td>
                <td className="whitespace-nowrap py-2 pl-3 text-right text-[13.5px] tabular-nums text-ink">
                  {formatValue(row.value)}
                </td>
                <td className="whitespace-nowrap py-2 pl-3 text-right text-[13.5px] tabular-nums text-textMuted">
                  {share(row.value).toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

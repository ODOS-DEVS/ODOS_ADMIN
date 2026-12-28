import clsx from "clsx";
import { ArrowDownRight, ArrowUpRight, Download, Info, Table2, BarChart3 } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";

import { CHART_INK, CATEGORICAL, OVERFLOW_COLOR, SEQUENTIAL } from "@/components/charts/chartPalette";
import { FigureValue } from "@/components/ui/FigureValue";
import { exportCsv } from "@/utils/exportCsv";
import { WEEKDAYS_MON_FIRST, hourLabel, type HealthLevel } from "@/utils/analyticsInsights";

/* ------------------------------------------------------------------------ */
/* (i) definitions                                                           */
/* ------------------------------------------------------------------------ */

/**
 * A small (i) after a metric name with its plain definition. Opens on hover
 * and on keyboard focus; the definition is also the button's accessible
 * description, so screen readers get it without the popover.
 */
export function InfoTip({ text, label = "What this means" }: { text: string; label?: string }) {
  const id = useId();
  const tipRef = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  // Keep the popover inside the viewport (8px gutter) when the icon sits near
  // an edge, e.g. a right-hand column on a phone.
  const clamp = () =>
    requestAnimationFrame(() => {
      const tip = tipRef.current;
      if (!tip) return;
      const rect = tip.getBoundingClientRect();
      if (rect.width === 0) return;
      const base = rect.left - shift;
      const right = base + rect.width;
      const gutter = 8;
      let next = 0;
      if (right > window.innerWidth - gutter) next = window.innerWidth - gutter - right;
      if (base + next < gutter) next = gutter - base;
      if (next !== shift) setShift(next);
    });
  return (
    <span className="group/tip relative inline-flex align-middle" onMouseEnter={clamp} onFocus={clamp}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className="relative inline-flex size-5 items-center justify-center rounded-full text-textSubtle transition-colors after:absolute after:-inset-3 after:content-[''] hover:text-ink2 focus-visible:text-ink2"
      >
        <Info className="size-3.5" aria-hidden />
      </button>
      <span
        ref={tipRef}
        id={id}
        role="tooltip"
        style={shift ? { marginLeft: shift } : undefined}
        className="pointer-events-none absolute left-1/2 top-full z-30 mt-1.5 hidden w-64 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl bg-surface px-3 py-2 text-left text-[12.5px] font-normal leading-[18px] text-ink2 shadow-overlay group-focus-within/tip:block group-hover/tip:block"
      >
        {text}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------------ */
/* Deltas and sparklines                                                     */
/* ------------------------------------------------------------------------ */

/**
 * "+12% vs previous 30 days". Colour only when up is clearly good or bad
 * (`upIsGood`); otherwise muted ink, because a rise in, say, average order
 * value is information, not a verdict. A null change (nothing to compare
 * against) says so in words instead of showing a made-up percentage.
 */
export function DeltaText({
  percent,
  label,
  upIsGood = true,
  emptyLabel,
}: {
  percent: number | null;
  label: string;
  upIsGood?: boolean | null;
  emptyLabel?: string;
}) {
  if (percent === null) {
    return <span className="text-[12.5px] text-textMuted">{emptyLabel ?? `Nothing to compare ${label}`}</span>;
  }
  const rounded = Math.round(percent);
  if (rounded === 0) {
    return <span className="text-[12.5px] text-textMuted">No change {label}</span>;
  }
  const up = rounded > 0;
  const tone =
    upIsGood === null ? "text-ink2" : up === upIsGood ? "text-success-text" : "text-danger-text";
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={clsx("inline-flex items-center gap-0.5 text-[12.5px] tabular-nums", tone)}>
      <Icon className="size-3" aria-hidden />
      {up ? "+" : "−"}
      {Math.abs(rounded)}% {label}
    </span>
  );
}

/** A tiny line of the daily values; the last point is marked. Decorative: the figure beside it carries the number. */
export function Sparkline({
  values,
  width = 96,
  height = 28,
  color = CATEGORICAL[0],
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  if (values.length < 2 || values.every((value) => value === 0)) {
    return <span className="block" style={{ width, height }} aria-hidden />;
  }
  const max = Math.max(...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const y = (value: number) => height - 3 - ((value - min) / span) * (height - 6);
  const path = values
    .map((value, index) => `${index === 0 ? "M" : "L"}${(index * step).toFixed(1)},${y(value).toFixed(1)}`)
    .join(" ");
  const lastX = (values.length - 1) * step;
  const lastY = y(values[values.length - 1]);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="block overflow-visible">
      <line x1={0} x2={width} y1={height - 3} y2={height - 3} stroke={CHART_INK.grid} strokeWidth={1} />
      <path d={path} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lastX} cy={lastY} r={2.5} fill={color} stroke={CHART_INK.surface} strokeWidth={1.5} />
    </svg>
  );
}

/** A KPI cell: label (+ definition), figure, change vs previous period, sparkline. */
export function TrendStat({
  label,
  info,
  value,
  delta,
  spark,
  footnote,
}: {
  label: string;
  info?: string;
  value: string;
  delta?: ReactNode;
  spark?: number[];
  footnote?: ReactNode;
}) {
  return (
    <div className="min-w-0 bg-surface px-4 py-3.5">
      <p className="flex items-center gap-1 text-[13px] font-medium leading-[18px] text-textMuted">
        {label}
        {info ? <InfoTip text={info} label={`About ${label.toLowerCase()}`} /> : null}
      </p>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <p className="figure text-[26px] font-semibold leading-[30px] text-ink">
          <FigureValue value={value} />
        </p>
        {spark ? <Sparkline values={spark} /> : null}
      </div>
      {delta ? <p className="mt-1">{delta}</p> : null}
      {footnote ? <p className="mt-0.5 text-[12.5px] text-textMuted">{footnote}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Health                                                                    */
/* ------------------------------------------------------------------------ */

const LEVEL_DOT: Record<HealthLevel, string> = {
  good: "bg-success",
  watch: "bg-warning",
  act: "bg-danger",
  none: "bg-neutral",
};

const LEVEL_WORD: Record<HealthLevel, string> = {
  good: "Healthy",
  watch: "Keep an eye on it",
  act: "Needs a look",
  none: "No data yet",
};

export type HealthItem = {
  key: string;
  label: string;
  value: string;
  level: HealthLevel;
  /** One line in plain words: what the number means right now. */
  meaning: string;
  /** How it's computed and where the line between healthy and not is drawn. */
  info: string;
  onOpen?: () => void;
  openLabel?: string;
};

/**
 * "3 of 3", "23 hours": numbers in Lora, the words between them in Plex, so a
 * value never reads as letter-spaced Lora.
 */
function MixedFigure({ value }: { value: string }) {
  const parts = value.split(/(\d[\d,.]*%?)/).filter(Boolean);
  return (
    <>
      {parts.map((part, index) =>
        /^\d/.test(part) ? (
          <span key={index} className="figure">{part}</span>
        ) : (
          <span key={index} className="font-sans text-[14px] font-normal text-textMuted">{part}</span>
        ),
      )}
    </>
  );
}

export function HealthGrid({ items }: { items: HealthItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <div key={item.key} className="flex min-w-0 flex-col bg-surface px-4 py-3">
          <p className="flex items-center gap-1 text-[13px] font-medium leading-[18px] text-textMuted">
            {item.label}
            <InfoTip text={item.info} label={`How ${item.label.toLowerCase()} is worked out`} />
          </p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="text-[22px] font-semibold leading-7 text-ink">
              <MixedFigure value={item.value} />
            </span>
            <span className="inline-flex items-center gap-1.5 text-[12.5px] text-ink2">
              <span className={clsx("size-[7px] shrink-0 rounded-full", LEVEL_DOT[item.level])} aria-hidden />
              {LEVEL_WORD[item.level]}
            </span>
          </p>
          <p className="mt-0.5 text-[12.5px] leading-[18px] text-textMuted">{item.meaning}</p>
          {item.onOpen ? (
            <button
              type="button"
              onClick={item.onOpen}
              className="mt-1.5 self-start text-[12.5px] font-medium text-ink2 underline decoration-lineStrong underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              {item.openLabel ?? "Open"}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Chart frame with a table view and CSV export                              */
/* ------------------------------------------------------------------------ */

export type TableColumn<T> = {
  header: string;
  value: (row: T) => string | number;
  /** Display form; falls back to value. */
  render?: (row: T) => ReactNode;
  numeric?: boolean;
};

/**
 * A chart container whose data is always readable without the chart: a
 * "Table" switch shows the same rows as a table, and "Export CSV" downloads
 * them. The title is meant to carry the finding ("Most orders arrive
 * between 10:00 and 12:00"), the description says what is plotted.
 */
export function InsightCard<T>({
  title,
  description,
  info,
  control,
  legend,
  children,
  table,
  className,
}: {
  title: string;
  description?: string;
  info?: string;
  control?: ReactNode;
  legend?: ReactNode;
  children: ReactNode;
  table?: { rows: T[]; columns: TableColumn<T>[]; filename: string; caption?: string };
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const hasRows = Boolean(table && table.rows.length > 0);
  return (
    <section className={clsx("flex min-w-0 flex-col rounded-card border border-line bg-surface", className)}>
      <header className="flex flex-col gap-2 px-4 pb-3 pt-3.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="flex items-start gap-1 font-display text-base font-semibold leading-6 text-ink">
            <span>{title}</span>
            {info ? <span className="pt-0.5"><InfoTip text={info} /></span> : null}
          </h3>
          {description ? <p className="mt-0.5 text-[13px] text-textMuted">{description}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {control}
          {table ? (
            <>
              <button
                type="button"
                onClick={() => setView(view === "chart" ? "table" : "chart")}
                aria-pressed={view === "table"}
                className="max-sm:min-h-10 inline-flex h-7 items-center gap-1.5 rounded-control px-2 text-[12.5px] font-medium text-ink2 transition-colors hover:bg-navHover hover:text-ink"
              >
                {view === "chart" ? <Table2 className="size-3.5" aria-hidden /> : <BarChart3 className="size-3.5" aria-hidden />}
                {view === "chart" ? "Table" : "Chart"}
              </button>
              <button
                type="button"
                disabled={!hasRows}
                onClick={() => table && exportCsv(table.filename, table.rows, table.columns.map((column) => ({ header: column.header, value: column.value })))}
                className="max-sm:min-h-10 inline-flex h-7 items-center gap-1.5 rounded-control px-2 text-[12.5px] font-medium text-ink2 transition-colors hover:bg-navHover hover:text-ink disabled:opacity-40"
              >
                <Download className="size-3.5" aria-hidden />
                CSV
              </button>
            </>
          ) : null}
        </div>
      </header>
      {legend && view === "chart" ? <div className="px-4 pb-3">{legend}</div> : null}
      <div className="min-w-0 flex-1 px-2 pb-4">
        {view === "table" && table ? <DataTableView table={table} /> : children}
      </div>
    </section>
  );
}

function DataTableView<T>({ table }: { table: { rows: T[]; columns: TableColumn<T>[]; caption?: string } }) {
  if (table.rows.length === 0) {
    return <p className="px-2 py-8 text-center text-[13.5px] text-textMuted">No rows in this period.</p>;
  }
  return (
    <div className="relative max-h-[360px] overflow-auto px-2">
      <table className="min-w-full text-[13px]">
        {table.caption ? <caption className="sr-only">{table.caption}</caption> : null}
        <thead className="sticky top-0 bg-surface">
          <tr className="border-b border-line">
            {table.columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={clsx(
                  "whitespace-nowrap px-2 py-2 text-[12.5px] font-medium text-textMuted",
                  column.numeric ? "text-right" : "text-left",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-lineSoft">
          {table.rows.map((row, index) => (
            <tr key={index}>
              {table.columns.map((column) => (
                <td
                  key={column.header}
                  className={clsx(
                    "px-2 py-1.5 text-ink",
                    column.numeric ? "whitespace-nowrap text-right tabular-nums" : "text-left",
                  )}
                >
                  {column.render ? column.render(row) : column.value(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Busy-times heatmap                                                        */
/* ------------------------------------------------------------------------ */

const EMPTY_CELL = CHART_INK.grid;

function cellColor(value: number, max: number) {
  if (value <= 0 || max <= 0) return EMPTY_CELL;
  const step = Math.min(SEQUENTIAL.length - 1, Math.floor((value / max) * SEQUENTIAL.length - 1e-9));
  return SEQUENTIAL[Math.max(0, step)];
}

/**
 * Weekday × hour grid of orders placed. One hue, darker = more orders, with a
 * scale legend. Hovering or focusing the grid reads the cell out in a line
 * under it rather than a floating tooltip, so it works with a keyboard and on
 * a phone (tap).
 */
export function HourHeatmap({ grid, unit = "order" }: { grid: number[][]; unit?: string }) {
  const [active, setActive] = useState<{ day: number; hour: number } | null>(null);
  const max = Math.max(0, ...grid.flat());
  const readout = active
    ? `${WEEKDAYS_MON_FIRST[active.day]} ${hourLabel(active.hour)}–${hourLabel((active.hour + 1) % 24)}: ${grid[active.day][active.hour]} ${unit}${grid[active.day][active.hour] === 1 ? "" : "s"}`
    : "Point at a square to read it.";
  return (
    <div className="px-2">
      <div
        className="grid gap-[2px]"
        style={{ gridTemplateColumns: "2rem repeat(24, minmax(0, 1fr))" }}
        onMouseLeave={() => setActive(null)}
        role="img"
        aria-label={`Orders by weekday and hour. Busiest square has ${max} ${unit}${max === 1 ? "" : "s"}. The table view lists every hour.`}
      >
        <span />
        {Array.from({ length: 24 }, (_, hour) => (
          <span key={hour} className="text-center text-[11px] leading-4 text-textMuted">
            {hour % 3 === 0 ? String(hour).padStart(2, "0") : ""}
          </span>
        ))}
        {grid.map((row, day) => (
          <div key={day} className="contents">
            <span className="pr-1 text-[12px] leading-none text-textMuted self-center">{WEEKDAYS_MON_FIRST[day]}</span>
            {row.map((value, hour) => (
              <span
                key={hour}
                onMouseEnter={() => setActive({ day, hour })}
                onClick={() => setActive({ day, hour })}
                className={clsx(
                  "h-3 rounded-[3px] transition-shadow sm:h-5",
                  active?.day === day && active?.hour === hour && "ring-2 ring-ink ring-offset-1",
                )}
                style={{ backgroundColor: cellColor(value, max) }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] tabular-nums text-ink2" aria-live="polite">{readout}</p>
        <div className="flex items-center gap-1.5 text-[12px] text-textMuted" aria-hidden>
          Fewer
          {[EMPTY_CELL, ...SEQUENTIAL].map((color) => (
            <span key={color} className="size-2.5 rounded-[3px]" style={{ backgroundColor: color }} />
          ))}
          More
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Funnel                                                                    */
/* ------------------------------------------------------------------------ */

export function FunnelBars({
  stages,
  note,
}: {
  stages: Array<{ key: string; label: string; count: number; definition: string }>;
  note?: ReactNode;
}) {
  const top = stages[0]?.count ?? 0;
  if (top === 0) {
    return <p className="px-2 py-10 text-center text-[13.5px] text-textMuted">No orders placed in this period.</p>;
  }
  return (
    <div className="px-2">
      <ol className="space-y-3">
        {stages.map((stage, index) => {
          const share = top > 0 ? stage.count / top : 0;
          const previous = index > 0 ? stages[index - 1].count : null;
          const lost = previous !== null ? previous - stage.count : 0;
          return (
            <li key={stage.key}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="flex items-center gap-1 text-[13.5px] text-ink">
                  {stage.label}
                  <InfoTip text={stage.definition} label={`About ${stage.label.toLowerCase()}`} />
                </p>
                <p className="shrink-0 text-[13.5px] tabular-nums text-ink">
                  <span className="font-medium">{stage.count}</span>
                  <span className="ml-1.5 text-[12.5px] text-textMuted">{Math.round(share * 100)}%</span>
                </p>
              </div>
              <span className="mt-1.5 block h-2 w-full overflow-hidden rounded-[4px] bg-lineSoft">
                <span
                  className="block h-full rounded-[4px]"
                  style={{ width: stage.count > 0 ? `${Math.max(share * 100, 1.5)}%` : "0%", backgroundColor: CATEGORICAL[0] }}
                />
              </span>
              {previous !== null && lost > 0 ? (
                <p className="mt-1 text-[12.5px] text-textMuted">
                  {lost} stopped before this step ({Math.round((lost / Math.max(previous, 1)) * 100)}% of the step before)
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      {note ? <p className="mt-4 text-[12.5px] leading-[18px] text-textMuted">{note}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Split bar (two-part share, emphasis form)                                 */
/* ------------------------------------------------------------------------ */

export function SplitBar({
  parts,
}: {
  parts: Array<{ label: string; value: number; emphasis?: boolean }>;
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return (
    <div>
      <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={parts.map((part) => `${part.label}: ${part.value}`).join(", ")}>
        {total === 0 ? (
          <span className="block h-full w-full bg-lineSoft" />
        ) : (
          parts
            .filter((part) => part.value > 0)
            .map((part) => (
              <span
                key={part.label}
                className="block h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${(part.value / total) * 100}%`, backgroundColor: part.emphasis ? CATEGORICAL[0] : OVERFLOW_COLOR }}
              />
            ))
        )}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2 text-[13px] text-ink2">
            <span className="size-2 rounded-[2px]" style={{ backgroundColor: part.emphasis ? CATEGORICAL[0] : OVERFLOW_COLOR }} aria-hidden />
            {part.label}
            <span className="font-medium tabular-nums text-ink">{part.value}</span>
            {total > 0 ? <span className="tabular-nums text-textMuted">{Math.round((part.value / total) * 100)}%</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Section heading                                                           */
/* ------------------------------------------------------------------------ */

/** A page section whose heading is the finding, with a one-line context under it. */
export function FindingSection({
  id,
  kicker,
  finding,
  context,
  action,
  children,
}: {
  id: string;
  /** The plain topic ("Revenue and orders"), set small above the finding. */
  kicker: string;
  finding: string;
  context?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-3 pt-2">
      <div className="flex flex-col gap-2 border-t border-line pt-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-textMuted">{kicker}</p>
          <h2 id={`${id}-title`} className="mt-0.5 font-display text-[21px] font-semibold leading-7 text-ink">
            {finding}
          </h2>
          {context ? <p className="mt-1 max-w-[78ch] text-[13.5px] leading-5 text-textMuted">{context}</p> : null}
        </div>
        {action ? <div className="flex shrink-0 flex-wrap gap-2">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

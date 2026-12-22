/**
 * A KPI figure. A leading currency code is set smaller and muted so the
 * number is what the eye reads (display only — the value string is unchanged).
 */
export function FigureValue({ value, className = "" }: { value: string; className?: string }) {
  const match = /^(GH₵|GHS|GH¢)\s?/.exec(value);
  if (!match) {
    return <span className={className}>{value}</span>;
  }
  return (
    <span className={className}>
      <span className="mr-0.5 text-[0.62em] font-medium text-textMuted">{match[1]}</span>
      {value.slice(match[0].length)}
    </span>
  );
}

/** Wrapper for a row of KPI cells: one container, cells split by hairlines. */
export const KPI_STRIP_CLASS =
  "grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line xl:grid-cols-4";

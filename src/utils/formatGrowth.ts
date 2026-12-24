/**
 * A growth figure people can read at a glance. Small changes keep one
 * decimal ("+4.2%"); big ones drop it ("+142%"); once something is ten times
 * what it was, a percentage stops meaning anything ("+18810.5%"), so it
 * reads as a multiple instead ("×189").
 *
 * Returns the magnitude only; the caller adds the sign or arrow.
 */
export function formatGrowthMagnitude(percent: number): string {
  const size = Math.abs(percent);
  if (percent >= 900) return `×${Math.round(percent / 100 + 1).toLocaleString()}`;
  if (size >= 100) return `${Math.round(size).toLocaleString()}%`;
  return `${size.toFixed(1)}%`;
}

/** Signed form: "+4.2%", "−12.0%", "×189". */
export function formatGrowth(percent: number): string {
  if (percent >= 900) return formatGrowthMagnitude(percent);
  return `${percent > 0 ? "+" : percent < 0 ? "−" : ""}${formatGrowthMagnitude(percent)}`;
}

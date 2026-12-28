/** Placeholder rows at the real 48px row height, so the table doesn't jump on load. */
export function TableSkeleton({ rows = 6, label = "Loading…" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="divide-y divide-lineSoft">
      <div className="h-9 border-b border-line" aria-hidden />
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex h-12 items-center gap-6 px-4" aria-hidden>
          <span className="h-2.5 w-28 animate-pulse rounded-full bg-navHover" />
          <span className="h-2.5 w-40 animate-pulse rounded-full bg-navHover" />
          <span className="ml-auto h-2.5 w-16 animate-pulse rounded-full bg-navHover" />
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

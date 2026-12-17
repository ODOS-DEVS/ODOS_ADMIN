import clsx from "clsx";
import { Search } from "lucide-react";
import type { ReactNode } from "react";

type FilterRowProps = {
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
  };
  children?: ReactNode;
  /** Pushed to the right of the row — a sort control, usually. */
  trailing?: ReactNode;
  className?: string;
};

/** Search box, then filter chips, then whatever sits on the right. 30px tall. */
export function FilterRow({ search, children, trailing, className }: FilterRowProps) {
  return (
    <div className={clsx("flex flex-wrap items-center gap-2", className)}>
      {search ? (
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-textSubtle"
          />
          <input
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder}
            aria-label={search.placeholder}
            className="h-[30px] w-[260px] max-w-full rounded-control border border-line bg-surface pl-8 pr-2.5 text-body text-textStrong outline-none transition placeholder:text-textSubtle focus:border-textSubtle"
          />
        </div>
      ) : null}
      {children}
      {trailing ? <div className="ml-auto flex items-center gap-2">{trailing}</div> : null}
    </div>
  );
}

type FilterChipProps = {
  label: string;
  /** The chosen value, shown after the label: "Date: last 30 days". */
  value?: string;
  options: Array<{ value: string; label: string }>;
  selected: string;
  onChange: (value: string) => void;
};

/**
 * A filter is a chip that states its current setting.
 *
 * The console used to show a row of identical dropdowns reading "Store",
 * "Payment", "Date" whether or not they were doing anything, so you could not
 * tell a filtered table from an unfiltered one without opening each. A chip
 * that is doing nothing says "Store"; one that is doing something says
 * "Store: Avantex" and takes a border to match.
 */
export function FilterChip({ label, options, selected, onChange }: FilterChipProps) {
  const active = options.find((option) => option.value === selected);
  const isFiltering = Boolean(selected) && selected !== "all";

  return (
    <span
      className={clsx(
        "relative inline-flex h-7 items-center rounded-control border text-body transition",
        isFiltering
          ? "border-textSubtle bg-surface text-textStrong"
          : "border-dashed border-line bg-surface text-textMuted hover:border-textSubtle",
      )}
    >
      <span className="pointer-events-none px-2.5">
        {label}
        {isFiltering && active ? `: ${active.label}` : ""}
      </span>
      {/* A native select keeps keyboard, screen-reader and mobile behaviour
          for free; it is laid over the chip rather than restyled.
          `appearance-none` matters as well as `opacity-0` — without it the
          engine still paints the control's own chrome above the chip. */}
      <select
        value={selected}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="absolute inset-0 w-full cursor-pointer appearance-none border-0 bg-transparent p-0 text-transparent opacity-0 outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}

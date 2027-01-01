import { Search } from "lucide-react";
import type { InputHTMLAttributes } from "react";

type SearchInputProps = InputHTMLAttributes<HTMLInputElement>;

/**
 * `className` sizes the field (e.g. `h-8` in the shell, default 36px).
 */
export function SearchInput({ className = "", ...rest }: SearchInputProps) {
  return (
    <label
      className={`flex h-9 items-center gap-2 rounded-control border max-sm:h-11 border-lineStrong bg-surface px-2.5 text-textMuted transition-colors hover:border-textSubtle focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15 ${className}`}
    >
      <Search className="size-4 shrink-0 text-textSubtle" strokeWidth={1.75} aria-hidden />
      <input
        type="search"
        className="h-full w-full min-w-0 bg-transparent text-sm text-textStrong outline-none placeholder:text-textSubtle"
        {...rest}
      />
    </label>
  );
}

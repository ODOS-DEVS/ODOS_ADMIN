import type { SelectHTMLAttributes } from "react";

type FilterSelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  options: Array<{ label: string; value: string }>;
};

export function FilterSelect({ options, className = "", ...rest }: FilterSelectProps) {
  return (
    <select className={`app-select w-auto min-w-[10rem] ${className}`} {...rest}>
      {options.map((option) => (
        <option key={option.value} value={option.value} className="bg-surface text-textStrong">
          {option.label}
        </option>
      ))}
    </select>
  );
}

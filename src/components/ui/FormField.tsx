import clsx from "clsx";
import type { ReactNode } from "react";

type FormFieldProps = {
  label: string;
  htmlFor?: string;
  required?: boolean;
  optional?: boolean;
  helper?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
};

/** Standard label + input + helper/error block. Use for any single form field. */
export function FormField({
  label,
  htmlFor,
  required = false,
  optional = false,
  helper,
  error,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={clsx("space-y-1.5", className, error && "[&_.app-input]:border-danger [&_.app-select]:border-danger [&_.app-textarea]:border-danger")}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-ink">
        {label}
        {required ? <span className="ml-1 font-normal text-textMuted">(required)</span> : null}
        {optional ? <span className="ml-1 font-normal text-textMuted">(optional)</span> : null}
      </label>
      {children}
      {error ? (
        <p className="text-[12.5px] text-danger-text">{error}</p>
      ) : helper ? (
        <p className="text-[12.5px] text-textMuted">{helper}</p>
      ) : null}
    </div>
  );
}

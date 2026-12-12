import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
};

/**
 * A 31px control with a 6px radius, measured from the redesign's frames.
 *
 * Previously a 40px pill filled with the accent for every primary action. The
 * design principle is "orange only for the main action", and a page with four
 * pills has no main action — so `secondary` is now the ordinary button and
 * `primary` is the one the page is actually for. Most call sites that pass no
 * variant are the exception rather than the rule, which is why the default
 * stays `secondary` rather than `primary`.
 */
const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-accent bg-accent text-accentForeground hover:bg-accent/90 focus-visible:ring-accent/30",
  secondary:
    "border border-line bg-surface text-textStrong hover:bg-surfaceMuted focus-visible:ring-accent/20",
  ghost:
    "border border-transparent bg-transparent text-textMuted hover:bg-surfaceMuted hover:text-textStrong focus-visible:ring-accent/15",
  danger:
    "border border-line bg-surface text-danger-text hover:bg-danger-soft focus-visible:ring-danger/25",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-7 gap-1.5 px-2.5 text-label",
  md: "h-8 gap-2 px-3 text-body",
};

export function Button({
  className,
  children,
  variant = "secondary",
  size = "md",
  isLoading = false,
  leftIcon,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(
        "inline-flex select-none items-center justify-center whitespace-nowrap rounded-control font-medium transition duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
        sizeClasses[size],
        variantClasses[variant],
        className,
      )}
      disabled={disabled || isLoading}
      {...rest}
    >
      {isLoading ? (
        <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : leftIcon ? (
        <span className="shrink-0">{leftIcon}</span>
      ) : null}
      <span>{children}</span>
    </button>
  );
}

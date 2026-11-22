import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  isLoading?: boolean;
  leftIcon?: ReactNode;
};

/**
 * Matches the Vendor Dashboard's buttons: pill-shaped, 40px tall, the accent
 * filled for the primary action and a 1px border for the rest.
 *
 * `rounded-full` is written literally rather than taken from the radius tokens
 * because it is not a step on that scale — it is the shape, at any height, and
 * `rounded-control` is for inputs and nav items.
 *
 * Previously 36px tall with a 6px radius and shadows suppressed, per a brief
 * that specified a squarer tool aesthetic. That is the one thing about these
 * buttons that is now deliberately different.
 */
const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-accent bg-accent text-accentForeground hover:bg-accent/90 focus-visible:ring-accent/30",
  secondary:
    "border border-line bg-surface text-textStrong hover:border-ink focus-visible:ring-accent/20",
  ghost:
    "border border-transparent bg-transparent text-textMuted hover:bg-surfaceMuted hover:text-textStrong focus-visible:ring-accent/15",
  danger:
    "border border-danger/30 bg-danger-soft text-danger hover:bg-danger/10 focus-visible:ring-danger/25",
};

export function Button({
  className,
  children,
  variant = "primary",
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
        "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-medium transition duration-150 select-none focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
        variantClasses[variant],
        className,
      )}
      disabled={disabled || isLoading}
      {...rest}
    >
      {isLoading ? (
        <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : leftIcon ? (
        <span className="shrink-0">{leftIcon}</span>
      ) : null}
      <span>{children}</span>
    </button>
  );
}

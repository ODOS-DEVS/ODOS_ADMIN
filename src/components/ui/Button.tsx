import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "dangerSolid";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  isLoading?: boolean;
  leftIcon?: ReactNode;
};

/**
 * Orange is reserved for the one action on a surface that moves work forward;
 * everything else is a bordered secondary or a quiet ghost.
 */
const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-accent bg-accent text-white hover:border-accentHover hover:bg-accentHover focus-visible:ring-accent/25 disabled:border-navSelected disabled:bg-navSelected disabled:text-textSubtle disabled:opacity-100",
  secondary:
    "border border-lineStrong bg-surface text-ink hover:border-textSubtle hover:bg-surfaceMuted focus-visible:ring-accent/20",
  ghost:
    "border border-transparent bg-transparent text-ink2 hover:bg-navHover hover:text-ink focus-visible:ring-accent/20",
  danger:
    "border border-dangerLine bg-surface text-danger-text hover:bg-danger-soft focus-visible:ring-danger/25",
  // For the button that carries out something serious, in the window that asks.
  dangerSolid:
    "border border-danger bg-danger text-white hover:border-danger-text hover:bg-danger-text focus-visible:ring-danger/25",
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
        "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-control px-3.5 text-sm font-medium transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 max-sm:min-h-11",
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

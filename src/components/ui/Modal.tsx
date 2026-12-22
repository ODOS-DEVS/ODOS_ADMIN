import { X } from "lucide-react";
import type { ReactNode } from "react";

type ModalProps = {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg" | "xl";
};

const sizeClasses: Record<NonNullable<ModalProps["size"]>, string> = {
  md: "max-w-2xl",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
};

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  size = "md",
}: ModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`flex max-h-[calc(100dvh-2rem)] w-full ${sizeClasses[size]} animate-sheet-in flex-col rounded-t-panel bg-surface shadow-overlay sm:rounded-panel`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-lineSoft px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold leading-6 text-ink">{title}</h2>
            {description ? <p className="mt-1 text-[13.5px] text-textMuted">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="-mr-1.5 grid size-8 shrink-0 place-items-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink max-sm:size-10"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="border-t border-lineSoft px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

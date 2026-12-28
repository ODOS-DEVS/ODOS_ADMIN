import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { useOverlayLock } from "@/hooks/useOverlayLock";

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
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Page scroll locked, Tab kept inside the dialog.
  useOverlayLock(panelRef, open);

  // Escape closes; focus moves into the dialog and returns where it came from.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const firstField = panel?.querySelector<HTMLElement>(
      "input:not([disabled]), select:not([disabled]), textarea:not([disabled])",
    );
    (firstField ?? panel)?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 !m-0 flex animate-fade-in items-end justify-center bg-ink/45 sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] w-full ${sizeClasses[size]} animate-sheet-in flex-col rounded-t-panel outline-none bg-surface shadow-overlay sm:rounded-panel`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-lineSoft px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-lg font-semibold leading-6 text-ink">{title}</h2>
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
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div className="border-t border-lineSoft px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}

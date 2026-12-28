import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

type ToastTone = "success" | "error" | "info" | "urgent";

type ToastAction = {
  label: string;
  onClick: () => void;
};

type Toast = {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  /** Optional single follow-up, e.g. "View" on a new-work alert. */
  action?: ToastAction;
  /** How long it stays. Defaults to 3.2s; toasts with an action stay longer. */
  durationMs?: number;
};

type ToastContextValue = {
  showToast: (toast: Omit<Toast, "id">) => void;
};

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<Toast, "id">) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      // Keep at most four on screen; the oldest goes first.
      setToasts((current) => [...current.slice(-3), { ...toast, id }]);
      const duration = toast.durationMs ?? (toast.action ? 8000 : 3200);
      window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:top-[72px] sm:w-[360px]"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const Icon =
            toast.tone === "success"
              ? CheckCircle2
              : toast.tone === "error" || toast.tone === "urgent"
                ? AlertCircle
                : Info;
          const iconTone =
            toast.tone === "success"
              ? "text-success"
              : toast.tone === "error"
                ? "text-danger"
                : toast.tone === "urgent"
                  ? "text-accent"
                  : "text-ink2"; // plain news is neutral; blue means "in progress"
          return (
            <div
              key={toast.id}
              role={toast.tone === "error" ? "alert" : "status"}
              className="pointer-events-auto flex animate-sheet-in gap-2.5 rounded-panel bg-surface px-4 py-3 shadow-overlay"
            >
              <Icon className={`mt-0.5 size-4 shrink-0 ${iconTone}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{toast.title}</p>
                {toast.description ? (
                  <p className="mt-0.5 text-[13px] text-textMuted">{toast.description}</p>
                ) : null}
                {toast.action ? (
                  <button
                    type="button"
                    onClick={() => {
                      toast.action?.onClick();
                      dismiss(toast.id);
                    }}
                    className="mt-1.5 -ml-1 rounded-md px-1 text-[13px] font-medium text-accent transition-colors hover:text-accentHover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
                  >
                    {toast.action.label}
                  </button>
                ) : null}
              </div>
              {toast.action ? (
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss"
                  className="max-sm:size-10 -mr-1.5 -mt-0.5 grid size-7 shrink-0 place-items-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within ToastProvider");
  }

  return context;
}

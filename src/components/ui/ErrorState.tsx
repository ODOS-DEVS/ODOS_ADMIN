import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/Button";

type ErrorStateProps = {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
};

export function ErrorState({
  title = "Couldn't load this",
  description,
  onRetry,
  retryLabel = "Retry",
}: ErrorStateProps) {
  return (
    <div role="alert" className="rounded-card border border-line bg-surface px-6 py-10 text-center">
      <h3 className="inline-flex items-center gap-2 font-display text-base font-semibold text-ink">
        <AlertTriangle className="size-4 shrink-0 text-danger-text" aria-hidden />
        {title}
      </h3>
      <p className="mx-auto mt-1.5 max-w-[60ch] text-[13.5px] text-textMuted">{description}</p>
      {onRetry ? (
        <div className="mt-4 flex justify-center">
          <Button variant="secondary" onClick={onRetry}>
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

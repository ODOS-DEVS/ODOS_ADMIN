import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";

/** The closest ancestor that scrolls, so the prefetch margin applies inside it. */
function scrollParent(node: HTMLElement | null): HTMLElement | null {
  let current = node?.parentElement ?? null;
  while (current && current !== document.body) {
    const { overflowY } = window.getComputedStyle(current);
    if ((overflowY === "auto" || overflowY === "scroll") && current.scrollHeight > current.clientHeight) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

/**
 * List footer that loads the next batch on its own as it nears the viewport.
 *
 * There is no "Load more" button: the next batch is fetched as soon as the
 * footer is within a screen-ish of view, and again after each batch while it
 * stays visible (a short page keeps filling until the list is long enough to
 * scroll). A failed batch stops the loop and offers "Try again".
 *
 * `onLoadMore` may return a promise; resolving `false` or rejecting counts as
 * a failure. `error` lets a caller report a failure it tracks itself.
 */
export function InfiniteScrollSentinel({
  hasMore,
  isLoadingMore,
  onLoadMore,
  summary,
  error,
  endLabel = "All records loaded",
}: {
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void | Promise<unknown>;
  summary?: string;
  error?: string | null;
  endLabel?: string;
}) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;
  const [failed, setFailed] = useState(false);
  const pendingRef = useRef(false);
  const hasFailed = failed || Boolean(error);

  const trigger = () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setFailed(false);
    let result: void | Promise<unknown>;
    try {
      result = onLoadMoreRef.current();
    } catch {
      pendingRef.current = false;
      setFailed(true);
      return;
    }
    Promise.resolve(result)
      .then((value) => setFailed(value === false))
      .catch(() => setFailed(true))
      .finally(() => {
        pendingRef.current = false;
      });
  };
  const triggerRef = useRef(trigger);
  triggerRef.current = trigger;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore || isLoadingMore || hasFailed || typeof IntersectionObserver === "undefined") {
      return;
    }

    // Re-created after every batch: a new observer reports the current
    // intersection straight away, so a footer that is still on screen keeps
    // loading until it is pushed out of view.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerRef.current();
        }
      },
      { root: scrollParent(node), rootMargin: "0px 0px 600px 0px", threshold: 0 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, hasFailed]);

  return (
    <div
      ref={sentinelRef}
      className="flex min-h-12 flex-col gap-2 border-t border-lineSoft px-4 py-2 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-[13px] tabular-nums text-textMuted">{summary}</p>
      <div className="flex items-center justify-end gap-2" aria-live="polite">
        {hasFailed && hasMore ? (
          <>
            <span className="text-[13px] text-danger-text">Couldn't load more.</span>
            <Button variant="secondary" onClick={() => trigger()}>
              Try again
            </Button>
          </>
        ) : hasMore ? (
          <span className="inline-flex items-center gap-2 text-[13px] text-textMuted">
            {isLoadingMore ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
            {isLoadingMore ? "Loading more…" : "Scroll for more"}
          </span>
        ) : (
          <span className="text-xs text-textSubtle">{endLabel}</span>
        )}
      </div>
    </div>
  );
}

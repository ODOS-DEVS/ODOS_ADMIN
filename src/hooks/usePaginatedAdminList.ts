import { useCallback, useEffect, useRef, useState } from "react";

import { ADMIN_PAGE_SIZE } from "@/api/adminPagination";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import type { AdminListParams, AdminPage } from "@/types/pagination";

/**
 * Server-paged admin list that grows as the operator scrolls.
 *
 * Each `goToPage(page + 1)` appends the next batch to `items` (the footer
 * sentinel calls it when it scrolls into view), so lists never show page
 * numbers or a "Load more" button. `page` is the number of batches loaded.
 *
 * - Changing `resetKey` (search, filters, tabs) starts again from the first
 *   batch; responses from the previous filter are discarded.
 * - A failed first load sets `error` (the list shows an error state with
 *   "Try again"). A failed later batch keeps the rows already shown, sets
 *   `loadMoreError`, and `goToPage` resolves `false` so the footer can offer
 *   "Try again" without blanking the list.
 * - `refresh()` reloads every batch already shown, in place.
 */
export function usePaginatedAdminList<T>({
  loadPage,
  getId,
  pageSize = ADMIN_PAGE_SIZE,
  enabled = true,
  resetKey = "",
}: {
  loadPage: (token: string, params: AdminListParams) => Promise<AdminPage<T>>;
  getId: (item: T) => string;
  pageSize?: number;
  enabled?: boolean;
  resetKey?: string;
}) {
  const { token } = useAdminAuth();
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const isMountedRef = useRef(false);
  const hasLoadedOnceRef = useRef(false);
  /** Bumped on every reset/refresh; responses from an older generation are dropped. */
  const generationRef = useRef(0);
  const appendingRef = useRef(false);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);

  const loadPageRef = useRef(loadPage);
  const getIdRef = useRef(getId);
  loadPageRef.current = loadPage;
  getIdRef.current = getId;

  const continues = useCallback(
    (result: AdminPage<T>) =>
      Boolean(result.has_more) && result.items.length >= pageSize && result.items.length > 0,
    [pageSize],
  );

  /** Merge by id so a row that shifted between batches is never shown twice. */
  const appendUnique = useCallback((current: T[], next: T[]) => {
    const resolveId = getIdRef.current;
    const seen = new Set(current.map(resolveId));
    return [...current, ...next.filter((item) => !seen.has(resolveId(item)))];
  }, []);

  /** Load the first batch, replacing whatever is shown. */
  const loadFirst = useCallback(async () => {
    if (!enabled || !token) return;
    const generation = ++generationRef.current;
    appendingRef.current = false;
    if (hasLoadedOnceRef.current) {
      setIsLoadingPage(true);
    } else {
      setIsLoading(true);
    }
    setError(null);
    setLoadMoreError(null);

    try {
      const result = await loadPageRef.current(token, { limit: pageSize, offset: 0 });
      if (!isMountedRef.current || generation !== generationRef.current) return;
      const more = continues(result);
      setItems(result.items);
      setPage(1);
      pageRef.current = 1;
      setHasMore(more);
      hasMoreRef.current = more;
      hasLoadedOnceRef.current = true;
    } catch (loadError) {
      if (!isMountedRef.current || generation !== generationRef.current) return;
      setItems([]);
      setHasMore(false);
      hasMoreRef.current = false;
      setError(loadError instanceof Error ? loadError.message : "Unable to load records.");
    } finally {
      if (isMountedRef.current && generation === generationRef.current) {
        setIsLoading(false);
        setIsLoadingPage(false);
      }
    }
  }, [continues, enabled, pageSize, token]);

  /** Append the next batch. Resolves `false` when it failed. */
  const loadNext = useCallback(async (): Promise<boolean> => {
    if (!enabled || !token || appendingRef.current || !hasMoreRef.current) return true;
    const generation = generationRef.current;
    const nextPage = pageRef.current + 1;
    appendingRef.current = true;
    setIsLoadingPage(true);
    setLoadMoreError(null);

    try {
      const result = await loadPageRef.current(token, {
        limit: pageSize,
        offset: (nextPage - 1) * pageSize,
      });
      if (!isMountedRef.current || generation !== generationRef.current) return true;
      const more = continues(result);
      setItems((current) => appendUnique(current, result.items));
      setPage(nextPage);
      pageRef.current = nextPage;
      setHasMore(more);
      hasMoreRef.current = more;
      return true;
    } catch (loadError) {
      if (!isMountedRef.current || generation !== generationRef.current) return true;
      setLoadMoreError(loadError instanceof Error ? loadError.message : "Unable to load more records.");
      return false;
    } finally {
      if (generation === generationRef.current) {
        appendingRef.current = false;
        if (isMountedRef.current) setIsLoadingPage(false);
      }
    }
  }, [appendUnique, continues, enabled, pageSize, token]);

  /** Reload every batch already shown, keeping the rows on screen meanwhile. */
  const refresh = useCallback(async () => {
    if (!enabled || !token) return;
    if (!hasLoadedOnceRef.current) {
      await loadFirst();
      return;
    }
    const generation = ++generationRef.current;
    appendingRef.current = false;
    const batches = Math.max(1, pageRef.current);
    setIsLoadingPage(true);
    setLoadMoreError(null);

    try {
      const results = await Promise.all(
        Array.from({ length: batches }, (_, index) =>
          loadPageRef.current(token, { limit: pageSize, offset: index * pageSize }),
        ),
      );
      if (!isMountedRef.current || generation !== generationRef.current) return;
      const merged = results.reduce<T[]>((all, result) => appendUnique(all, result.items), []);
      const more = continues(results[results.length - 1]);
      setItems(merged);
      setHasMore(more);
      hasMoreRef.current = more;
      setError(null);
    } catch (loadError) {
      if (!isMountedRef.current || generation !== generationRef.current) return;
      setLoadMoreError(loadError instanceof Error ? loadError.message : "Unable to refresh records.");
    } finally {
      if (isMountedRef.current && generation === generationRef.current) {
        setIsLoadingPage(false);
      }
    }
  }, [appendUnique, continues, enabled, loadFirst, pageSize, token]);

  /**
   * Kept for the existing call sites: asking for the page after the last one
   * loaded appends it; asking for page 1 reloads from the top. Anything else
   * is ignored, since there are no page numbers to jump between.
   */
  const goToPage = useCallback(
    (targetPage: number): Promise<boolean> => {
      if (targetPage === pageRef.current + 1) return loadNext();
      if (targetPage === 1) return loadFirst().then(() => true);
      return Promise.resolve(true);
    },
    [loadFirst, loadNext],
  );

  const replaceItem = useCallback((nextItem: T) => {
    const resolveId = getIdRef.current;
    setItems((current) =>
      current.map((item) => (resolveId(item) === resolveId(nextItem) ? nextItem : item)),
    );
  }, []);

  const removeItem = useCallback((id: string) => {
    const resolveId = getIdRef.current;
    setItems((current) => current.filter((item) => resolveId(item) !== id));
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      generationRef.current += 1;
      hasLoadedOnceRef.current = false;
      appendingRef.current = false;
      pageRef.current = 1;
      hasMoreRef.current = false;
      setItems([]);
      setPage(1);
      setIsLoading(false);
      setIsLoadingPage(false);
      setHasMore(false);
      setError(null);
      setLoadMoreError(null);
      return;
    }

    if (!token) {
      return;
    }

    void loadFirst();
    // resetKey intentionally retriggers the first-batch fetch.
  }, [enabled, resetKey, token]);

  return {
    items,
    page,
    pageSize,
    isLoading,
    isLoadingPage,
    hasMore,
    error,
    loadMoreError,
    goToPage,
    loadMore: loadNext,
    refresh,
    replaceItem,
    removeItem,
    setItems,
  };
}

/** @deprecated Use usePaginatedAdminList — kept as alias during migration. */
export const useInfiniteAdminList = usePaginatedAdminList;

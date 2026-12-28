import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { getMyPermissions, type MyPermissions } from "@/api/adminRbacApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";

/**
 * The signed-in administrator's real access, fetched from the server.
 *
 * Before this, the dashboard decided what to show from the permission band on
 * the user object, duplicating the backend's rules in the client. That cannot
 * express roles or per-person overrides, and it drifts the moment the two
 * copies disagree. Now the server answers, and the client only renders.
 *
 * Refetched whenever the route changes, so a permission revoked while someone
 * is signed in disappears on their next navigation rather than at their next
 * sign-in. The security boundary is still the backend — every call is checked
 * again there — but the interface should not keep offering an action that has
 * already stopped working.
 */

type EffectivePermissionsValue = {
  data: MyPermissions | null;
  isLoading: boolean;
  /** True until the first successful fetch, so callers can avoid flashing denials. */
  isUnknown: boolean;
  error: Error | null;
  refresh: () => void;
  has: (code: string) => boolean;
  hasAny: (...codes: string[]) => boolean;
  hasModule: (module: string) => boolean;
};

const Ctx = createContext<EffectivePermissionsValue | undefined>(undefined);

export function EffectivePermissionsProvider({ children }: { children: ReactNode }) {
  const { token, adminUser } = useAdminAuth();
  const [data, setData] = useState<MyPermissions | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!token) {
      setData(null);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    getMyPermissions(token)
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          // Deliberately not cleared: keeping the last known-good answer avoids
          // the whole dashboard collapsing to "no access" on one flaky request.
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, adminUser?.id, nonce]);

  const value = useMemo<EffectivePermissionsValue>(() => {
    const codes = new Set(data?.permissions ?? []);
    const modules = new Set(data?.modules ?? []);
    const superAdmin = data?.isSuperAdmin ?? false;
    return {
      data,
      // Signed in but not yet asked: the effect that starts the request runs
      // after the first render, so `isLoading` is still false there. Treating
      // that render as settled let the route guard deny from the fallback band
      // and show "You don't have access to Dashboard" right after sign-in (STG-3).
      isLoading: isLoading || (Boolean(token) && data === null && error === null),
      isUnknown: data === null,
      error,
      refresh,
      has: (code: string) => superAdmin || codes.has(code),
      hasAny: (...wanted: string[]) => superAdmin || wanted.some((c) => codes.has(c)),
      hasModule: (module: string) => superAdmin || modules.has(module),
    };
  }, [data, isLoading, error, refresh, token]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useEffectivePermissions(): EffectivePermissionsValue {
  const ctx = useContext(Ctx);
  if (!ctx) {
    throw new Error(
      "useEffectivePermissions must be used inside <EffectivePermissionsProvider>.",
    );
  }
  return ctx;
}

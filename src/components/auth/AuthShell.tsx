import type { ReactNode } from "react";

import { AuthBrandMark } from "@/components/auth/AuthBrandMark";
import { resolveEnvironment } from "@/utils/environment";

export type AuthShowcaseContent = {
  /** Kept for callers; not rendered. */
  title: string;
  /** One plain sentence about this screen; must match the form state. */
  description: string;
  /** Kept for callers; not rendered. */
  tagline?: string;
};

type AuthShellProps = {
  children: ReactNode;
  footer?: ReactNode;
  showcase: AuthShowcaseContent;
  brandLinkTo?: string;
};

/**
 * Auth screens: one centred column on the light canvas, the wordmark top-left.
 * Outside production a small environment tag sits beside it, so nobody signs
 * in to the wrong backend; production shows nothing about infrastructure.
 */
export function AuthShell({ children, footer, showcase, brandLinkTo = "/login" }: AuthShellProps) {
  const environment = resolveEnvironment();
  const showEnvironment = environment.key !== "production";

  return (
    <div className="flex min-h-dvh w-full flex-col bg-canvas">
      <header className="flex h-14 shrink-0 items-center gap-3 px-5 sm:px-8">
        <AuthBrandMark to={brandLinkTo} />
        {showEnvironment ? (
          <span className="inline-flex items-center gap-1.5 rounded-chip border border-line bg-surface px-2 py-0.5 text-xs text-textMuted">
            <span className="size-1.5 rounded-full bg-warning" aria-hidden />
            {environment.label}
          </span>
        ) : null}
      </header>

      <main className="flex flex-1 flex-col items-center px-5 pb-12 pt-8 sm:justify-center sm:pb-24 sm:pt-0">
        <div className="w-full max-w-[380px]">
          {children}
          {showcase.description ? (
            <p className="mt-8 text-[13px] leading-5 text-textMuted">{showcase.description}</p>
          ) : null}
          {footer ? (
            <div className="mt-5 border-t border-line pt-5 text-left text-[13.5px] text-textMuted">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

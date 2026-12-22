import type { ReactNode } from "react";

import { AuthBrandMark } from "@/components/auth/AuthBrandMark";
import { AuthShowcasePanel } from "@/components/auth/AuthShowcasePanel";
import { resolveEnvironment } from "@/utils/environment";

export type AuthShowcaseContent = {
  /** Kept for callers; not rendered on the panel. */
  title: string;
  /** One plain, factual sentence shown on the panel; must match the form state. */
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

export function AuthShell({ children, footer, showcase, brandLinkTo = "/login" }: AuthShellProps) {
  const environment = resolveEnvironment();

  return (
    <div className="flex min-h-dvh w-full flex-col bg-canvas lg:h-dvh lg:flex-row lg:overflow-hidden">
      {/* Below lg the panel collapses into a slim bar. */}
      <div className="flex h-14 shrink-0 items-center justify-between bg-ink px-5 text-white lg:hidden">
        <span className="flex items-center gap-2">
          <AuthBrandMark to={brandLinkTo} tone="inverse" />
          <span className="size-1.5 rounded-full bg-accent" aria-hidden />
        </span>
        <span className="text-[12.5px] text-white/70">{environment.label}</span>
      </div>

      <div className="hidden shrink-0 lg:block lg:w-[38%] lg:max-w-[520px]">
        <AuthShowcasePanel description={showcase.description} brandLinkTo={brandLinkTo} environmentLabel={environment.label} />
      </div>

      <main className="flex w-full flex-1 flex-col lg:overflow-y-auto">
        <div className="flex flex-1 flex-col px-5 pb-10 pt-10 sm:px-10 lg:justify-center lg:px-16 lg:py-12">
          <div className="w-full max-w-[360px] lg:mx-auto">{children}</div>
          {footer ? (
            <div className="mt-8 w-full max-w-[360px] border-t border-line pt-5 text-left text-[13.5px] text-textMuted lg:mx-auto">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

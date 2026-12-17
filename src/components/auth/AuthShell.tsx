import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type AuthShellProps = {
  children: ReactNode;
  footer?: ReactNode;
};

/**
 * One centred column, 360px wide, on the page ground.
 *
 * The previous shell gave half the viewport to a purple panel showing a
 * mocked-up dashboard: GH₵48,210 of revenue, 128 orders, 12 queued payouts,
 * none of it real. It is the first thing anyone sees of this product and it
 * was inventing numbers, which is the habit the whole redesign is against.
 * The frames replace it with nothing at all.
 */
export function AuthShell({ children, footer }: AuthShellProps) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 py-12">
      <div className="w-full max-w-[360px]">
        <Link to="/login" className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid size-7 place-items-center rounded-control bg-accent text-section font-semibold lowercase text-accentForeground"
          >
            o
          </span>
          <span className="text-section font-semibold text-textStrong">odos admin</span>
        </Link>

        <div className="mt-12">{children}</div>

        {footer ? <div className="mt-8 text-body text-textMuted">{footer}</div> : null}
      </div>

      <p className="mt-12 text-label text-textSubtle">admin.odos.market</p>
    </div>
  );
}

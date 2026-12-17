import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import { resolveCrumbs } from "@/components/layout/navigation";
import { useRecordCrumbLabel } from "@/components/layout/RecordCrumb";

type TopbarProps = {
  onMenu: () => void;
  onOpenCommandPalette: () => void;
};

/**
 * "Sat 12 Dec · 19:40 GMT", as the frames show it.
 *
 * An operations console is read in a shared timezone — a payout cut-off or a
 * delivery SLA means nothing without one — so the bar states which clock the
 * page's timestamps are on rather than leaving it to be assumed.
 */
function useWallClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    // Tick on the minute boundary, not every 60s from mount, so the displayed
    // minute changes when the minute does.
    let timeout: number;
    const schedule = () => {
      const delay = 60_000 - (Date.now() % 60_000);
      timeout = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, delay);
    };
    schedule();
    return () => window.clearTimeout(timeout);
  }, []);

  const date = now.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const time = now.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const zone =
    new Intl.DateTimeFormat("en-GB", { timeZoneName: "short" })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? "";

  return `${date} · ${time} ${zone}`;
}

export function Topbar({ onMenu, onOpenCommandPalette }: TopbarProps) {
  const { pathname } = useLocation();
  const recordLabel = useRecordCrumbLabel();
  const crumbs = resolveCrumbs(pathname, recordLabel ?? undefined);
  const clock = useWallClock();

  return (
    <header className="sticky top-0 z-20 flex h-topbar items-center gap-3 border-b border-line bg-surface px-4 lg:px-gutter">
      <button
        type="button"
        onClick={onMenu}
        aria-label="Open navigation"
        className="grid size-8 shrink-0 place-items-center rounded-control text-textMuted transition hover:bg-surfaceMuted hover:text-textStrong lg:hidden"
      >
        <Menu className="size-4" aria-hidden />
      </button>

      {/* The page's own H1 names the page. The bar says where it sits, which
          is the part the H1 cannot tell you. */}
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-1.5 text-body">
          {crumbs.map((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            return (
              <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                {index > 0 ? (
                  <span aria-hidden className="text-textSubtle">
                    /
                  </span>
                ) : null}
                {crumb.to && !isLast ? (
                  <Link
                    to={crumb.to}
                    className="truncate text-textMuted transition hover:text-textStrong"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={`truncate ${isLast ? "text-textStrong" : "text-textMuted"}`}
                  >
                    {crumb.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <button
        type="button"
        onClick={onOpenCommandPalette}
        className="hidden h-[30px] w-[300px] shrink-0 items-center gap-2 rounded-control bg-canvas px-2.5 text-left text-body text-textMuted transition hover:bg-surfaceMuted md:flex"
      >
        <span className="min-w-0 flex-1 truncate">Search orders, products, vendors</span>
        <kbd className="shrink-0 font-sans text-micro text-textSubtle">⌘K</kbd>
      </button>

      <button
        type="button"
        onClick={onOpenCommandPalette}
        aria-label="Search"
        className="grid size-8 shrink-0 place-items-center rounded-control text-textMuted transition hover:bg-surfaceMuted hover:text-textStrong md:hidden"
      >
        <span aria-hidden className="text-body">
          ⌘K
        </span>
      </button>

      <p className="hidden shrink-0 text-label text-textMuted lg:block">{clock}</p>
    </header>
  );
}

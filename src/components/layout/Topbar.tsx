import { Menu, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { CommandPalette } from "@/components/search/CommandPalette";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { resolvePageTitle } from "@/utils/pageTitles";

type TopbarProps = {
  onMenu: () => void;
};

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.isContentEditable ||
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT"
  );
}

export function Topbar({ onMenu }: TopbarProps) {
  const { adminUser } = useAdminAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);

  // ⌘K / Ctrl+K opens search from anywhere; "/" does too when you are not
  // typing in a field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTypingTarget(event.target) &&
        !document.querySelector("[role='dialog'][aria-modal='true']")
      ) {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const pageTitle = resolvePageTitle(pathname);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas">
      {/* One row at every width, like the Vendor Dashboard's header. The
          search field opens the command palette (also ⌘K, Ctrl+K or "/");
          below `md` it collapses to an icon and the palette fills the screen. */}
      <div className="flex h-14 items-center gap-1.5 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
          className="-ml-2 grid size-10 shrink-0 place-items-center rounded-control text-ink2 transition-colors hover:bg-navHover hover:text-ink lg:size-9 lg:hidden"
        >
          <Menu className="size-4" aria-hidden />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
          <span className="hidden text-textMuted sm:inline">Admin</span>
          <span aria-hidden className="hidden text-lineStrong sm:inline">
            /
          </span>
          <span className="truncate font-medium text-ink">{pageTitle}</span>
        </nav>

        <button
          type="button"
          id="global-search"
          onClick={() => setPaletteOpen(true)}
          aria-label="Search orders, users, vendors, stores, products and pages"
          aria-keyshortcuts="Meta+K Control+K /"
          aria-haspopup="dialog"
          className="group mr-1 hidden h-8 items-center gap-2 rounded-control border border-lineStrong bg-surface px-2.5 text-left text-sm text-textSubtle transition-colors hover:border-textSubtle focus-visible:border-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/15 md:flex md:w-[280px] lg:w-80"
        >
          <Search className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className="min-w-0 flex-1 truncate">Search orders, users, vendors</span>
          <kbd
            aria-hidden
            className="rounded-md border border-line bg-surfaceMuted px-1.5 font-sans text-xs leading-[18px] text-textMuted"
          >
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label="Search"
          aria-haspopup="dialog"
          className="grid size-10 shrink-0 place-items-center rounded-control text-ink2 transition-colors hover:bg-navHover hover:text-ink lg:size-9 md:hidden"
        >
          <Search className="size-4" aria-hidden />
        </button>

        <NotificationCenter />

        <button
          type="button"
          onClick={() => navigate("/settings")}
          className="flex min-h-10 shrink-0 items-center gap-2 rounded-control p-1 transition-colors hover:bg-navHover sm:pr-2.5 lg:min-h-9"
          aria-label="Your account and settings"
        >
          <UserAvatar
            name={adminUser?.fullName ?? "Admin"}
            imageUrl={adminUser?.avatarUrl}
            size="sm"
            className="size-7 shrink-0 text-xs"
          />
          <span className="hidden min-w-0 text-left sm:block">
            <span className="block max-w-[10rem] truncate text-[13.5px] font-medium text-ink">
              {adminUser?.fullName ?? "Admin"}
            </span>
          </span>
        </button>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </header>
  );
}

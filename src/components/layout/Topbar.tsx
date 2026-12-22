import { Bell, Menu, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { SearchInput } from "@/components/ui/SearchInput";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useOpsQueueBadges } from "@/hooks/useOpsQueueBadges";
import { resolvePageTitle } from "@/utils/pageTitles";

type TopbarProps = {
  onMenu: () => void;
};

function resolveSearchTarget(raw: string) {
  const query = raw.trim();
  if (!query) return null;

  const lower = query.toLowerCase();
  if (lower.startsWith("ord") || /^#?\d{4,}/.test(query) || lower.includes("order")) {
    return `/orders/full?q=${encodeURIComponent(query.replace(/^order:?\s*/i, ""))}`;
  }
  if (lower.startsWith("vendor") || lower.startsWith("store")) {
    return `/vendors/full?q=${encodeURIComponent(query.replace(/^(vendor|store):?\s*/i, ""))}`;
  }
  return `/users/full?q=${encodeURIComponent(query)}`;
}

export function Topbar({ onMenu }: TopbarProps) {
  const { adminUser } = useAdminAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { badges } = useOpsQueueBadges();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const submitSearch = () => {
    const target = resolveSearchTarget(query);
    if (target) {
      navigate(target);
      setQuery("");
    }
  };

  // ⌘K / Ctrl+K jumps to marketplace search from anywhere.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const desktop = document.getElementById("global-search");
        if (desktop && desktop.offsetParent !== null) {
          desktop.focus();
        } else {
          setSearchOpen(true);
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const pageTitle = resolvePageTitle(pathname);
  const alertCount = useMemo(
    () =>
      badges.pendingOrders +
      badges.pendingVendorApplications +
      badges.pendingProducts +
      badges.openReturnRequests +
      badges.supportWaitingOnAdmin +
      badges.pendingWithdrawals,
    [badges],
  );

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas">
      {/* One row at every width, like the Vendor Dashboard's header. The search
          field is the thing that does not fit on a phone, so below `md` it
          collapses behind a toggle and expands into a second row only when
          asked for — rather than permanently making the header two rows tall
          and pushing the page content down. */}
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

        <form
          className="relative mr-1 hidden md:block md:w-[280px] lg:w-80"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <SearchInput
            placeholder="Search orders, users, vendors"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search marketplace"
            aria-keyshortcuts="Meta+K Control+K"
            id="global-search"
            className="h-8 pr-11"
          />
          <kbd
            aria-hidden
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md border border-line bg-surfaceMuted px-1.5 text-xs leading-[18px] text-textMuted"
          >
            ⌘K
          </kbd>
        </form>

        <button
          type="button"
          onClick={() => setSearchOpen((open) => !open)}
          aria-label="Search"
          aria-expanded={searchOpen}
          className="grid size-10 shrink-0 place-items-center rounded-control text-ink2 transition-colors hover:bg-navHover hover:text-ink lg:size-9 md:hidden"
        >
          <Search className="size-4" aria-hidden />
        </button>

        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          aria-label={
            alertCount > 0
              ? `Open attention queues, ${alertCount} alerts`
              : "Open attention queues"
          }
          className="relative grid size-10 shrink-0 place-items-center rounded-control text-ink2 transition-colors hover:bg-navHover hover:text-ink lg:size-9"
        >
          <Bell className="size-4" aria-hidden />
          {alertCount > 0 ? (
            <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 text-xs font-semibold leading-none tabular-nums text-white">
              {alertCount > 99 ? "99+" : alertCount}
            </span>
          ) : null}
        </button>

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

      {searchOpen ? (
        <form
          className="border-t border-line bg-canvas px-4 py-3 md:hidden"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
            setSearchOpen(false);
          }}
        >
          <SearchInput
            autoFocus
            placeholder="Search orders, users, vendors"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search marketplace"
          />
        </form>
      ) : null}
    </header>
  );
}

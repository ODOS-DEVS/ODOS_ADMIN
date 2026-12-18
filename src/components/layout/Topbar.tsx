import { Bell, Menu, Search } from "lucide-react";
import { useMemo, useState } from "react";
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

  const initials = adminUser?.fullName
    ?.split(" ")
    .map((segment) => segment[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/85 backdrop-blur">
      {/* One row at every width, like the Vendor Dashboard's header. The search
          field is the thing that does not fit on a phone, so below `md` it
          collapses behind a toggle and expands into a second row only when
          asked for — rather than permanently making the header two rows tall
          and pushing the page content down. */}
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation"
          className="grid size-10 shrink-0 place-items-center rounded-full border border-line text-textStrong transition hover:border-ink lg:hidden"
        >
          <Menu className="size-4" aria-hidden />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
          <span className="hidden text-textMuted sm:inline">Admin</span>
          <span aria-hidden className="hidden text-line sm:inline">
            /
          </span>
          <span className="truncate font-semibold text-textStrong">{pageTitle}</span>
        </nav>

        <form
          className="hidden md:block md:w-64 lg:w-80"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <SearchInput
            placeholder="Search users, orders, vendors..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search marketplace"
          />
        </form>

        <button
          type="button"
          onClick={() => setSearchOpen((open) => !open)}
          aria-label="Search"
          aria-expanded={searchOpen}
          className="grid size-10 shrink-0 place-items-center rounded-full border border-line text-textStrong transition hover:border-ink md:hidden"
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
          className="relative grid size-10 shrink-0 place-items-center rounded-full border border-line text-textStrong transition hover:border-ink"
        >
          <Bell className="size-4" aria-hidden />
          {alertCount > 0 ? (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold tabular-nums text-accentForeground">
              {alertCount > 99 ? "99+" : alertCount}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => navigate("/settings")}
          className="flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface p-1 pr-1 transition hover:border-ink sm:pr-3"
          aria-label="Your account and settings"
        >
          <UserAvatar
            name={adminUser?.fullName ?? "Admin"}
            imageUrl={adminUser?.avatarUrl}
            size="sm"
            className="size-8 shrink-0 text-[11px]"
          />
          <span className="hidden min-w-0 text-left sm:block">
            <span className="block max-w-[10rem] truncate text-sm font-medium text-textStrong">
              {adminUser?.fullName ?? "Admin"}
            </span>
          </span>
        </button>
      </div>

      {searchOpen ? (
        <form
          className="border-t border-line px-4 py-3 md:hidden"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
            setSearchOpen(false);
          }}
        >
          <SearchInput
            autoFocus
            placeholder="Search users, orders, vendors..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search marketplace"
          />
        </form>
      ) : null}
    </header>
  );
}

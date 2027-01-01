import clsx from "clsx";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";

import { AdminHeaderActions, AdminPageSkeleton, HeaderActionButton } from "@/components/admin/AdminShell";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { useResourceAccess } from "@/hooks/useResourceAccess";

/**
 * The Resources hub shell: one header, one row of tabs, the tab's content.
 *
 * Resources is the public site's Explore & Learn destination; this is where
 * it is filled. Guided videos sit here too — they are the same video assets
 * the mobile app's guides play, and a video resource can reuse one.
 */

type HubTab = { to: string; label: string; needs: "resources" | "guides" };

const TABS: HubTab[] = [
  { to: "/resources/library", label: "Library", needs: "resources" },
  { to: "/resources/sections", label: "Homepage", needs: "resources" },
  { to: "/resources/categories", label: "Categories", needs: "resources" },
  { to: "/resources/suggestions", label: "Suggestions", needs: "resources" },
  { to: "/resources/analytics", label: "Analytics", needs: "resources" },
  { to: "/resources/guided-videos", label: "Guided videos", needs: "guides" },
];

export function ResourcesLayout() {
  const access = useResourceAccess();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const tabs = TABS.filter((tab) => (tab.needs === "resources" ? access.canView : access.canViewGuides));
  const onLibrary = pathname.startsWith("/resources/library");

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between" data-section="Resources">
        <div className="min-w-0">
          <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">
            Resources
          </h1>
          <p className="mt-1 max-w-[70ch] text-sm text-textMuted">
            Odos's Explore &amp; Learn hub on the website: videos, quick guides, feature spotlights, tips and updates
            for shoppers, vendors and service providers. Everything published here appears at /resources.
          </p>
        </div>
        {access.canManage && onLibrary ? (
          <AdminHeaderActions>
            <HeaderActionButton leftIcon={<Plus className="size-4" />} onClick={() => navigate("/resources/new")}>
              New resource
            </HeaderActionButton>
          </AdminHeaderActions>
        ) : null}
      </div>

      <nav aria-label="Resources sections" className="relative no-scrollbar overflow-x-auto shadow-[inset_0_-1px_0_theme(colors.line)]">
        <div className="flex min-w-max gap-5">
          {tabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                clsx(
                  "inline-flex h-10 items-center border-b-2 text-[13.5px] font-medium transition-colors max-sm:h-11",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/30",
                  isActive ? "border-ink text-ink" : "border-transparent text-textMuted hover:text-ink",
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </div>
      </nav>

      {access.canView && !access.canManage && !access.isLoadingPermissions && !pathname.startsWith("/resources/guided-videos") ? (
        <InlineAlert>{access.manageDenied}</InlineAlert>
      ) : null}

      {/* Its own boundary, so switching tabs keeps the header and tabs on screen. */}
      <Suspense fallback={<AdminPageSkeleton blocks={2} />}>
        <Outlet />
      </Suspense>
    </div>
  );
}

/** `/resources` lands on the first tab this admin can open. */
export function ResourcesIndexRedirect() {
  const access = useResourceAccess();
  return <Navigate to={access.canView ? "/resources/library" : "/resources/guided-videos"} replace />;
}

export default ResourcesLayout;

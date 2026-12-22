import { Suspense, useState } from "react";
import { Outlet } from "react-router-dom";

import { Sidebar } from "@/components/layout/Sidebar";
import { RouteGuard } from "@/components/layout/RouteGuard";
import { Topbar } from "@/components/layout/Topbar";

export function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-canvas text-textStrong">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      {/* Offset must track the sidebar width in Sidebar.tsx. */}
      <div className="lg:pl-[15rem]">
        <Topbar onMenu={() => setIsSidebarOpen(true)} />
        <main id="main" className="min-w-0 px-4 pb-12 pt-6 sm:px-6 lg:px-8">
          {/* One boundary for every routed page. The pages behind sign-in are
              code-split, so this catches all of them while they load rather
              than each route declaring its own Suspense. */}
          <Suspense
            fallback={
              <div className="flex min-h-64 items-center justify-center p-8">
                <span
                  className="size-6 animate-spin rounded-full border-2 border-accent border-t-transparent"
                  role="status"
                  aria-label="Loading page"
                />
              </div>
            }
          >
            <RouteGuard>
              <Outlet />
            </RouteGuard>
          </Suspense>
        </main>
      </div>
    </div>
  );
}

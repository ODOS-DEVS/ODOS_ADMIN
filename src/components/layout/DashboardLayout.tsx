import { Suspense, useState } from "react";
import { Outlet } from "react-router-dom";

import { Sidebar } from "@/components/layout/Sidebar";
import { RouteGuard } from "@/components/layout/RouteGuard";
import { Topbar } from "@/components/layout/Topbar";
import { UrgentBanner } from "@/components/notifications/UrgentBanner";
import { AlertCenterProvider } from "@/hooks/useAlertCenter";

export function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    // One alert centre per signed-in shell: it polls the queues and
    // notifications once and feeds the bell, the banner and the tab title.
    <AlertCenterProvider>
    <div className="min-h-screen bg-canvas text-textStrong">
      <a
        href="#main"
        className="sr-only rounded-control focus:z-[70] bg-surface px-3 py-2 text-sm font-medium text-ink shadow-overlay focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
      {/* Offset must track the sidebar width in Sidebar.tsx. */}
      <div className="shell-column lg:pl-[15rem]">
        <Topbar onMenu={() => setIsSidebarOpen(true)} />
        <UrgentBanner />
        <main
          id="main"
          tabIndex={-1}
          className="min-w-0 px-4 pb-[max(3rem,env(safe-area-inset-bottom))] pt-6 outline-none sm:px-6 lg:px-8"
        >
          {/* One boundary for every routed page. The pages behind sign-in are
              code-split, so this catches all of them while they load rather
              than each route declaring its own Suspense. */}
          <Suspense
            fallback={
              <div className="flex min-h-64 items-center justify-center p-8">
                <span
                  className="size-6 animate-spin rounded-full border-2 border-lineStrong border-t-ink2"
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
    </AlertCenterProvider>
  );
}

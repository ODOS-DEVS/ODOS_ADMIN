import { Suspense, useCallback, useEffect, useState } from "react";
import { Outlet } from "react-router-dom";

import { CommandPalette } from "@/components/layout/CommandPalette";
import { RecordCrumbProvider } from "@/components/layout/RecordCrumb";
import { Sidebar } from "@/components/layout/Sidebar";
import { RouteGuard } from "@/components/layout/RouteGuard";
import { Topbar } from "@/components/layout/Topbar";

export function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  const openPalette = useCallback(() => setIsPaletteOpen(true), []);
  const closePalette = useCallback(() => setIsPaletteOpen(false), []);

  // ⌘K / Ctrl-K from anywhere that isn't already a text field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setIsPaletteOpen((open) => !open);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <RecordCrumbProvider>
    <div className="min-h-screen bg-canvas text-textStrong">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onOpenCommandPalette={openPalette}
      />
      {/* Offset tracks `w-sidebar`, which both this and Sidebar.tsx read from
          the theme, so the two cannot drift apart. */}
      <div className="lg:pl-sidebar">
        <Topbar onMenu={() => setIsSidebarOpen(true)} onOpenCommandPalette={openPalette} />
        <main id="main" className="min-w-0 px-4 py-6 lg:px-gutter">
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
      <CommandPalette isOpen={isPaletteOpen} onClose={closePalette} />
    </div>
    </RecordCrumbProvider>
  );
}

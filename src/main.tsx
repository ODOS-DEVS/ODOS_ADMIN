import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "@/App";
import { warmBackendIfNeeded } from "@/api/client";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AdminAuthProvider } from "@/hooks/useAdminAuth";
import { EffectivePermissionsProvider } from "@/hooks/useEffectivePermissions";
import { AdminRealtimeProvider } from "@/hooks/useAdminRealtime";
import { ToastProvider } from "@/hooks/useToast";
import "@/index.css";

void warmBackendIfNeeded().catch(() => {
  // Dashboard and auth flows retry on their own if warmup fails here.
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AdminAuthProvider>
            {/* Inside AdminAuthProvider because it needs the token, and above
                App so every page can ask what the signed-in administrator may
                actually do. */}
            <EffectivePermissionsProvider>
              <AdminRealtimeProvider>
                <App />
              </AdminRealtimeProvider>
            </EffectivePermissionsProvider>
          </AdminAuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>,
);

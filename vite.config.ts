import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// Where `npm run dev` forwards /api.
//
// The default is the LOCAL stack, not a hosted one. It used to be
// https://appbe.odos.market, which meant the ordinary `npm run dev` pointed the admin
// dashboard at PRODUCTION — every save, approval, suspension and refund issued from a
// development build landed on real data. Local is the safe default; reaching a hosted
// environment should be the thing you have to ask for.
//
// Start the backend with `docker compose up` in ODOS_MOBILE_BACKEND; 8080 is nginx, which is
// the entry point that matches how the API is reached in a deployment. Use 8000 to bypass the
// proxy when you need to tell an application fault from a proxy one.
//
// To point at a hosted environment deliberately:
//   DEV_API_PROXY_TARGET=https://appbe-staging.odos.market npm run dev
//
// Confirm which one you actually reached — do not assume. `/api/health` reports `branch`:
// "main" is production, "staging" is staging, "unknown" is local.
const DEV_API_TARGET = process.env.DEV_API_PROXY_TARGET ?? "http://localhost:8080";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "./src"),
    },
  },
  server: {
    proxy: {
      // Node makes this request, not the browser, so the backend's CORS rules
      // never come into it. `changeOrigin` rewrites the Host header, which the
      // TLS vhost on the far end needs to route correctly.
      "/api": {
        target: DEV_API_TARGET,
        changeOrigin: true,
        secure: true,
        ws: true,
      },
    },
  },
});

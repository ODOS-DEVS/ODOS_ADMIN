/**
 * Which backend this build talks to, for display only (sidebar footer, auth
 * panel). Derived from the API base URL the build was configured with.
 */
export type AppEnvironment = {
  key: "local" | "staging" | "production";
  label: string;
  /** Tailwind background class for the 6px dot. */
  dotClass: string;
};

export function resolveEnvironment(): AppEnvironment {
  const base = String(import.meta.env.VITE_API_BASE_URL ?? "").toLowerCase();
  if (base.includes("staging")) {
    return { key: "staging", label: "Staging", dotClass: "bg-warning" };
  }
  if (base.includes("appbe.odos.market")) {
    return { key: "production", label: "Production", dotClass: "bg-success" };
  }
  return { key: "local", label: "Local", dotClass: "bg-neutral" };
}

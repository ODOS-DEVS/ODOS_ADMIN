import { resolveEnvironment } from "@/utils/environment";

/**
 * The public Odos website this admin build belongs to, for "Open on site".
 *
 * `VITE_STOREFRONT_URL` wins when set. Otherwise it follows the API the build
 * talks to (see `resolveEnvironment`): production → odos.market, anything
 * else → staging, since local development proxies to the staging API.
 */
export function storefrontBaseUrl(): string {
  const configured = String(import.meta.env.VITE_STOREFRONT_URL ?? "").trim();
  if (/^https?:\/\//i.test(configured)) return configured.replace(/\/+$/, "");
  return resolveEnvironment().key === "production" ? "https://odos.market" : "https://staging.odos.market";
}

export function publicResourceUrl(slug: string): string {
  return `${storefrontBaseUrl()}/resources/${encodeURIComponent(slug)}`;
}

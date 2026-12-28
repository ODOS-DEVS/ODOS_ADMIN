/** Longest slug the editor will produce; long enough for a full title, short enough for a URL. */
export const MAX_SLUG_LENGTH = 80;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A URL slug from a title: lowercase ASCII, words joined by single hyphens.
 *
 * Accents are folded ("Café" → "cafe") rather than dropped, and "&" reads as
 * "and", so a title like "Vouchers & discounts" gives `vouchers-and-discounts`.
 * Cut at a word boundary where possible so a slug never ends mid-word.
 */
export function slugify(input: string, maxLength = MAX_SLUG_LENGTH): string {
  const base = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (base.length <= maxLength) return base;
  const cut = base.slice(0, maxLength);
  const lastHyphen = cut.lastIndexOf("-");
  return (lastHyphen > maxLength / 2 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/g, "");
}

/** Why a slug cannot be used, or null when it is fine. */
export function slugProblem(slug: string): string | null {
  if (!slug.trim()) return "Add a slug — it is the end of the page's web address.";
  if (slug.length > MAX_SLUG_LENGTH) return `Keep the slug to ${MAX_SLUG_LENGTH} characters or fewer.`;
  if (!SLUG_PATTERN.test(slug)) {
    return "Use lowercase letters, numbers and single hyphens only, e.g. how-vouchers-work.";
  }
  return null;
}

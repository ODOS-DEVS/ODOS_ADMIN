import type { Product } from "@/types";

export type CheckVerdict = "pass" | "warn" | "manual";

export type ReviewCheck = {
  id: string;
  label: string;
  verdict: CheckVerdict;
  /** Short right-aligned note: "19% above median — within range". */
  note?: string;
};

/**
 * Phone numbers and messaging handles hidden in listing copy.
 *
 * The designers found this in live data — "A product description and a review
 * contain phone numbers, which moves sales off ODOS" — and it is the one
 * check on the review panel that can be made exactly rather than estimated.
 *
 * Ghanaian mobile numbers are ten digits beginning 02/05, and are written with
 * every combination of spaces, dashes and the +233 country code; the digits
 * are counted after stripping separators rather than matched in place. Partly
 * masked numbers ("024 *** ****") are caught too, because a masked number in
 * a description is still an instruction to call it.
 */
const CONTACT_PATTERNS: Array<{ pattern: RegExp; note: string }> = [
  {
    pattern: /(?:\+?233|0)[\s.-]*(?:2|5)[\s.-]*(?:[\d*][\s.-]*){7,9}/,
    note: "Description contains a phone number",
  },
  {
    pattern: /\b(?:whats\s?app|telegram|snapchat|instagram|dm\s+me|call\s+me)\b/i,
    note: "Description points buyers off ODOS",
  },
  {
    pattern: /[\w.+-]+@[\w-]+\.[\w.]{2,}/,
    note: "Description contains an email address",
  },
];

export function findContactDetails(text: string): string | null {
  for (const { pattern, note } of CONTACT_PATTERNS) {
    if (pattern.test(text)) return note;
  }
  return null;
}

/** Median of a list, or null when there is nothing to compare against. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

/**
 * The reviewer's checklist for one product.
 *
 * Three of the four are computed; "Category is correct" cannot be, so it is
 * marked `manual` and drawn as an open box rather than being silently ticked.
 * A checklist that pre-ticks what it has not checked is worse than no
 * checklist, because it transfers confidence it has not earned.
 */
export function buildProductChecks(
  product: Product,
  categoryMedian: number | null,
): ReviewCheck[] {
  const contactIssue = findContactDetails(`${product.description} ${product.name}`);

  const priceNote = (() => {
    if (categoryMedian === null || categoryMedian <= 0) {
      return { verdict: "manual" as CheckVerdict, note: "No category median yet" };
    }
    const delta = Math.round(((product.price - categoryMedian) / categoryMedian) * 100);
    const direction = delta >= 0 ? "above" : "below";
    const magnitude = Math.abs(delta);
    return {
      verdict: magnitude > 150 ? ("warn" as CheckVerdict) : ("pass" as CheckVerdict),
      note:
        magnitude === 0
          ? "At the category median"
          : `${magnitude}% ${direction} median — ${magnitude > 150 ? "check this" : "within range"}`,
    };
  })();

  return [
    {
      id: "photos",
      label: "Photos show the actual item",
      // Only the count can be verified from here; whether they show the item
      // is the reviewer's call, so a product with photos stays `manual`.
      verdict: product.images.length === 0 ? "warn" : "manual",
      note:
        product.images.length === 0
          ? "No photos uploaded"
          : `${product.images.length} photo${product.images.length === 1 ? "" : "s"}`,
    },
    {
      id: "price",
      label: "Price looks right for the category",
      verdict: priceNote.verdict,
      note: priceNote.note,
    },
    {
      id: "contact",
      label: "No phone numbers or off-platform contact",
      verdict: contactIssue ? "warn" : "pass",
      note: contactIssue ?? undefined,
    },
    {
      id: "category",
      label: "Category is correct",
      verdict: "manual",
      note: product.category || "Uncategorised",
    },
  ];
}

/** The one-line hint above the decision buttons, or null when nothing is off. */
export function decisionHint(checks: ReviewCheck[]): string | null {
  const warning = checks.find((check) => check.verdict === "warn");
  if (!warning) return null;
  if (warning.id === "contact") {
    return "Request changes is suggested because of the contact details.";
  }
  if (warning.id === "photos") return "This listing has no photos.";
  if (warning.id === "price") return "This price is well outside the category's range.";
  return null;
}

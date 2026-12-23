/**
 * The inline formatting a resource's text may carry: **bold**, _italic_ and
 * [links](/path or https://…). Nothing else — there is no HTML anywhere in a
 * resource, so this parser produces tokens that the preview renders as React
 * elements, never markup strings.
 */

export type InlineToken =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "italic"; text: string }
  | { type: "link"; text: string; href: string };

// One alternation, leftmost match wins. Bold before italic so `**` is never
// read as two empty italics. Italic underscores must sit at word edges, so
// snake_case words like saved_stores stay as typed. Link targets stop at
// whitespace or ")".
const INLINE_PATTERN = /\*\*([^*\n]+?)\*\*|(?<![A-Za-z0-9])_([^_\n]+?)_(?![A-Za-z0-9])|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

/** True for the only link targets a resource may use: https, or a path on the Odos site. */
export function isAllowedHref(href: string): boolean {
  const value = href.trim();
  if (value.startsWith("/")) return !value.startsWith("//");
  return /^https:\/\/[^\s/]+\.[^\s]+/i.test(value);
}

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) tokens.push({ type: "text", text: text.slice(cursor, index) });
    if (match[1] !== undefined) {
      tokens.push({ type: "bold", text: match[1] });
    } else if (match[2] !== undefined) {
      tokens.push({ type: "italic", text: match[2] });
    } else if (match[3] !== undefined && match[4] !== undefined) {
      // A link to anywhere else is shown as its words only.
      tokens.push(
        isAllowedHref(match[4])
          ? { type: "link", text: match[3], href: match[4] }
          : { type: "text", text: match[3] },
      );
    }
    cursor = index + match[0].length;
  }
  if (cursor < text.length) tokens.push({ type: "text", text: text.slice(cursor) });
  return tokens;
}

/** Links in `text` whose target is not allowed, so the editor can say so before saving. */
export function disallowedLinks(text: string): string[] {
  const bad: string[] = [];
  for (const match of text.matchAll(/\[([^\]\n]+)\]\(([^)\s]*)\)/g)) {
    if (!isAllowedHref(match[2] ?? "")) bad.push(match[2] ?? "");
  }
  return bad;
}

/** The words without formatting marks — for summaries, search and counting. */
export function plainText(text: string): string {
  return parseInline(text)
    .map((token) => token.text)
    .join("");
}

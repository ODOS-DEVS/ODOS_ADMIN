import type { ReactNode } from "react";

/**
 * Case- and accent-insensitive token matching for the command palette.
 *
 * "kofi acc" finds "Kofi's Accra Market"; "ama" finds "Áma"; every token must
 * appear somewhere in the record's searchable text. Scoring favours matches at
 * the start of the main field and exact reference IDs.
 */

export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    // Apostrophes and quotes vanish so "Womens Tote" finds "Women’s Tote Bag".
    // Hyphens, dots and @ stay: order numbers and emails rely on them.
    .replace(/[’'‘ʼ`"“”]/g, "")
    .toLowerCase();
}

export function tokenize(query: string) {
  return normalize(query)
    .split(/\s+/)
    .map((token) => token.replace(/^#/, ""))
    .filter(Boolean);
}

export type Indexed<T> = {
  item: T;
  /** Normalised primary field (name, order number). */
  primary: string;
  /** Normalised everything else, space-joined. */
  haystack: string;
};

export function indexRecords<T>(items: T[], primary: (item: T) => string, others: (item: T) => Array<string | null | undefined>) {
  return items.map<Indexed<T>>((item) => {
    const main = normalize(primary(item) ?? "");
    return {
      item,
      primary: main,
      haystack: `${main} ${normalize(others(item).filter(Boolean).join(" "))}`,
    };
  });
}

export function scoreRecord(record: { primary: string; haystack: string }, tokens: string[]) {
  if (tokens.length === 0) return 0;
  let score = 0;
  for (const token of tokens) {
    const at = record.haystack.indexOf(token);
    if (at === -1) return -1;
    if (record.primary === token) score += 100;
    else if (record.primary.startsWith(token)) score += 40;
    else if (record.primary.includes(` ${token}`)) score += 25;
    else if (record.primary.includes(token)) score += 15;
    else if (at === 0 || record.haystack[at - 1] === " ") score += 8;
    else score += 2;
  }
  // Shorter primary fields that match are usually what was meant.
  return score - Math.min(record.primary.length, 60) / 60;
}

/** Best `limit` matches, without sorting the whole list. */
export function searchIndexed<T>(records: Array<Indexed<T>>, tokens: string[], limit: number) {
  const top: Array<{ record: Indexed<T>; score: number }> = [];
  let total = 0;
  for (const record of records) {
    const score = scoreRecord(record, tokens);
    if (score < 0) continue;
    total += 1;
    if (top.length < limit) {
      top.push({ record, score });
      top.sort((a, b) => b.score - a.score);
    } else if (score > top[top.length - 1].score) {
      top[top.length - 1] = { record, score };
      top.sort((a, b) => b.score - a.score);
    }
  }
  return { items: top.map((entry) => entry.record.item), total };
}

/**
 * Wraps each matched token in <mark>. Works on the original text by mapping
 * every original character to its normalised form, so accents survive.
 */
export function highlight(text: string, tokens: string[]): ReactNode {
  if (!text || tokens.length === 0) return text;
  const normChars: string[] = [];
  const map: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const n = normalize(text[i]);
    for (const ch of n) {
      normChars.push(ch);
      map.push(i);
    }
  }
  const norm = normChars.join("");
  const marked = new Array<boolean>(text.length).fill(false);
  for (const token of tokens) {
    let from = 0;
    while (from <= norm.length - token.length) {
      const at = norm.indexOf(token, from);
      if (at === -1) break;
      for (let k = at; k < at + token.length; k += 1) marked[map[k]] = true;
      from = at + token.length;
    }
  }
  const parts: ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    const on = marked[i];
    let j = i;
    while (j < text.length && marked[j] === on) j += 1;
    const chunk = text.slice(i, j);
    parts.push(
      on ? (
        <mark key={i} className="rounded-[3px] bg-navSelected px-px font-semibold text-ink">
          {chunk}
        </mark>
      ) : (
        chunk
      ),
    );
    i = j;
  }
  return parts;
}

import type { ResourceBlock, ResourceBlockType } from "@/types/resources";
import { disallowedLinks, isAllowedHref, plainText } from "@/utils/resources/inlineText";

/**
 * Body blocks: creating, checking and converting the structured content of a
 * resource. Pure functions only, so the rules can be exercised without a page.
 *
 * Limits are deliberately generous — the server has the final say; these only
 * catch the mistakes worth flagging before a round trip.
 */
export const BLOCK_LIMITS = {
  maxBlocks: 60,
  heading: 160,
  paragraph: 5000,
  tip: 1000,
  caption: 300,
  stepTitle: 160,
  stepText: 2000,
  maxSteps: 30,
  listItem: 500,
  maxListItems: 40,
  question: 300,
  answer: 3000,
  maxQa: 40,
} as const;

export function createBlock(type: ResourceBlockType): ResourceBlock {
  switch (type) {
    case "paragraph":
      return { type, text: "" };
    case "heading":
      return { type, text: "" };
    case "tip":
      return { type, text: "" };
    case "image":
      return { type, url: "", caption: "" };
    case "steps":
      return { type, items: [{ title: "", text: "" }] };
    case "list":
      return { type, items: [""] };
    case "qa":
      return { type, items: [{ q: "", a: "" }] };
  }
}

/** A problem with one block. `item` points at the step/list entry/question when it is that specific. */
export type BlockIssue = { index: number; item?: number; message: string };

/** An image may be an https URL or a path on the Odos site. */
export function isAllowedImageUrl(url: string): boolean {
  return isAllowedHref(url);
}

function textIssues(
  index: number,
  text: string,
  label: string,
  max: number,
  item?: number,
): BlockIssue[] {
  const issues: BlockIssue[] = [];
  if (!text.trim()) issues.push({ index, item, message: `${label} is empty.` });
  else if (text.length > max) issues.push({ index, item, message: `${label} is ${text.length - max} characters too long (max ${max}).` });
  for (const href of disallowedLinks(text)) {
    issues.push({
      index,
      item,
      message: `The link "${href || "(empty)"}" won't work — links must start with https:// or a site path like /sell.`,
    });
  }
  return issues;
}

export function validateBlocks(blocks: ResourceBlock[]): BlockIssue[] {
  const issues: BlockIssue[] = [];
  if (blocks.length > BLOCK_LIMITS.maxBlocks) {
    issues.push({ index: BLOCK_LIMITS.maxBlocks, message: `Keep it to ${BLOCK_LIMITS.maxBlocks} blocks or fewer.` });
  }

  blocks.forEach((block, index) => {
    switch (block.type) {
      case "paragraph":
        issues.push(...textIssues(index, block.text, "This paragraph", BLOCK_LIMITS.paragraph));
        break;
      case "heading":
        issues.push(...textIssues(index, block.text, "This heading", BLOCK_LIMITS.heading));
        break;
      case "tip":
        issues.push(...textIssues(index, block.text, "This tip", BLOCK_LIMITS.tip));
        break;
      case "image":
        if (!block.url.trim()) issues.push({ index, message: "Add the image — upload one or paste its link." });
        else if (!isAllowedImageUrl(block.url)) issues.push({ index, message: "Image links must start with https://" });
        if ((block.caption ?? "").length > BLOCK_LIMITS.caption) {
          issues.push({ index, message: `The caption is too long (max ${BLOCK_LIMITS.caption}).` });
        }
        break;
      case "steps":
        if (block.items.length === 0) issues.push({ index, message: "Add at least one step." });
        if (block.items.length > BLOCK_LIMITS.maxSteps) {
          issues.push({ index, message: `Keep it to ${BLOCK_LIMITS.maxSteps} steps; split longer tasks into two guides.` });
        }
        block.items.forEach((step, item) => {
          issues.push(...textIssues(index, step.title, `Step ${item + 1}'s title`, BLOCK_LIMITS.stepTitle, item));
          if (step.text.trim()) {
            issues.push(...textIssues(index, step.text, `Step ${item + 1}'s text`, BLOCK_LIMITS.stepText, item));
          }
          if (step.imageUrl && step.imageUrl.trim() && !isAllowedImageUrl(step.imageUrl)) {
            issues.push({ index, item, message: `Step ${item + 1}'s image link must start with https://` });
          }
        });
        break;
      case "list":
        if (block.items.filter((entry) => entry.trim()).length === 0) {
          issues.push({ index, message: "Add at least one point to the list." });
        }
        if (block.items.length > BLOCK_LIMITS.maxListItems) {
          issues.push({ index, message: `Keep lists to ${BLOCK_LIMITS.maxListItems} points.` });
        }
        block.items.forEach((entry, item) => {
          if (!entry.trim()) return; // blank points are dropped on save
          issues.push(...textIssues(index, entry, `Point ${item + 1}`, BLOCK_LIMITS.listItem, item));
        });
        break;
      case "qa":
        if (block.items.length === 0) issues.push({ index, message: "Add at least one question." });
        if (block.items.length > BLOCK_LIMITS.maxQa) {
          issues.push({ index, message: `Keep it to ${BLOCK_LIMITS.maxQa} questions.` });
        }
        block.items.forEach((entry, item) => {
          issues.push(...textIssues(index, entry.q, `Question ${item + 1}`, BLOCK_LIMITS.question, item));
          issues.push(...textIssues(index, entry.a, `The answer to question ${item + 1}`, BLOCK_LIMITS.answer, item));
        });
        break;
    }
  });
  return issues;
}

/** Trimmed copies with blank list points and empty optional fields removed — what gets saved. */
export function normalizeBlocks(blocks: ResourceBlock[]): ResourceBlock[] {
  return blocks.map((block) => {
    switch (block.type) {
      case "paragraph":
      case "heading":
      case "tip":
        return { ...block, text: block.text.trim() };
      case "image": {
        const caption = (block.caption ?? "").trim();
        return caption ? { type: "image", url: block.url.trim(), caption } : { type: "image", url: block.url.trim() };
      }
      case "steps":
        return {
          type: "steps",
          items: block.items.map((step) => {
            const imageUrl = (step.imageUrl ?? "").trim();
            const base = { title: step.title.trim(), text: step.text.trim() };
            return imageUrl ? { ...base, imageUrl } : base;
          }),
        };
      case "list":
        return { type: "list", items: block.items.map((entry) => entry.trim()).filter(Boolean) };
      case "qa":
        return { type: "qa", items: block.items.map((entry) => ({ q: entry.q.trim(), a: entry.a.trim() })) };
    }
  });
}

/** Roughly how long the body takes to read, at 200 words a minute. Shown as a hint; the server computes the real one. */
export function estimateReadingMinutes(blocks: ResourceBlock[]): number {
  const words = blocks
    .flatMap((block) => {
      switch (block.type) {
        case "paragraph":
        case "heading":
        case "tip":
          return [block.text];
        case "image":
          return [block.caption ?? ""];
        case "steps":
          return block.items.flatMap((step) => [step.title, step.text]);
        case "list":
          return block.items;
        case "qa":
          return block.items.flatMap((entry) => [entry.q, entry.a]);
      }
    })
    .map(plainText)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

// ---------------------------------------------------------------------------
// Wire format. Only steps differ (`image_url`); everything else is the same
// keys in either case. Unknown block types from the server are dropped rather
// than shown as broken editors.

type WireBlock = Record<string, unknown> & { type?: unknown };

const str = (value: unknown) => (typeof value === "string" ? value : "");

export function blocksFromApi(raw: unknown): ResourceBlock[] {
  if (!Array.isArray(raw)) return [];
  const blocks: ResourceBlock[] = [];
  for (const entry of raw as WireBlock[]) {
    if (!entry || typeof entry !== "object") continue;
    switch (entry.type) {
      case "paragraph":
      case "heading":
      case "tip":
        blocks.push({ type: entry.type, text: str(entry.text) });
        break;
      case "image":
        blocks.push({ type: "image", url: str(entry.url), caption: str(entry.caption) });
        break;
      case "steps":
        blocks.push({
          type: "steps",
          items: (Array.isArray(entry.items) ? (entry.items as WireBlock[]) : []).map((step) => ({
            title: str(step?.title),
            text: str(step?.text),
            imageUrl: str(step?.image_url ?? step?.imageUrl) || undefined,
          })),
        });
        break;
      case "list":
        blocks.push({
          type: "list",
          items: (Array.isArray(entry.items) ? entry.items : []).map((item) => str(item)),
        });
        break;
      case "qa":
        blocks.push({
          type: "qa",
          items: (Array.isArray(entry.items) ? (entry.items as WireBlock[]) : []).map((item) => ({
            q: str(item?.q),
            a: str(item?.a),
          })),
        });
        break;
      default:
        break;
    }
  }
  return blocks;
}

export function blocksToApi(blocks: ResourceBlock[]): Array<Record<string, unknown>> {
  return normalizeBlocks(blocks).map((block) => {
    if (block.type !== "steps") return { ...block };
    return {
      type: "steps",
      items: block.items.map((step) =>
        step.imageUrl ? { title: step.title, text: step.text, image_url: step.imageUrl } : { title: step.title, text: step.text },
      ),
    };
  });
}

/** Move the entry at `from` to `to`, returning a new array. Out-of-range moves return the input unchanged. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = items.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

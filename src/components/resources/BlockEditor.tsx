import clsx from "clsx";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import type { ReactNode } from "react";

import { ImageField } from "@/components/resources/ImageField";
import type { QaItem, ResourceBlock, ResourceBlockType, StepItem } from "@/types/resources";
import { createBlock, moveItem, type BlockIssue } from "@/utils/resources/blocks";
import { BLOCK_LABELS } from "@/utils/resources/resourceMeta";

/**
 * The structured body editor. Each block is a small form for its own shape —
 * there is no free HTML, only the inline marks shown in the hint.
 */

function IconAction({
  label,
  onClick,
  disabled,
  children,
  tone = "default",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  tone?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={clsx(
        "inline-flex size-7 items-center justify-center rounded-md transition-colors disabled:opacity-30 max-sm:size-10",
        tone === "danger" ? "text-textMuted hover:bg-danger-soft hover:text-danger-text" : "text-textMuted hover:bg-navHover hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

export function FormattingHint() {
  return (
    <p className="text-[12.5px] text-textMuted">
      Formatting: <code className="rounded bg-navSelected px-1">**bold**</code>{" "}
      <code className="rounded bg-navSelected px-1">_italic_</code>{" "}
      <code className="rounded bg-navSelected px-1">[link text](/sell)</code> — links go to a page on Odos or an
      https:// address. No HTML.
    </p>
  );
}

function TextArea({
  value,
  onChange,
  placeholder,
  rows = 3,
  disabled,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <textarea
      className="app-textarea w-full"
      rows={rows}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function RowList<T>({
  items,
  onChange,
  render,
  create,
  addLabel,
  itemName,
  disabled,
  minItems = 1,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  render: (item: T, index: number, update: (next: T) => void) => ReactNode;
  create: () => T;
  addLabel: string;
  itemName: string;
  disabled?: boolean;
  minItems?: number;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {render(item, index, (next) => onChange(items.map((entry, i) => (i === index ? next : entry))))}
          </div>
          {!disabled ? (
            <div className="flex shrink-0 flex-col gap-0.5 pt-0.5 sm:flex-row">
              <IconAction label={`Move ${itemName} ${index + 1} up`} onClick={() => onChange(moveItem(items, index, index - 1))} disabled={index === 0}>
                <ArrowUp className="size-3.5" aria-hidden />
              </IconAction>
              <IconAction
                label={`Move ${itemName} ${index + 1} down`}
                onClick={() => onChange(moveItem(items, index, index + 1))}
                disabled={index === items.length - 1}
              >
                <ArrowDown className="size-3.5" aria-hidden />
              </IconAction>
              <IconAction
                label={`Remove ${itemName} ${index + 1}`}
                onClick={() => onChange(items.filter((_, i) => i !== index))}
                disabled={items.length <= minItems}
                tone="danger"
              >
                <X className="size-3.5" aria-hidden />
              </IconAction>
            </div>
          ) : null}
        </div>
      ))}
      {!disabled ? (
        <button
          type="button"
          onClick={() => onChange([...items, create()])}
          className="max-sm:min-h-10 inline-flex h-8 items-center gap-1.5 rounded-control px-2 text-[13px] font-medium text-ink2 hover:bg-navHover hover:text-ink"
        >
          <Plus className="size-3.5" aria-hidden />
          {addLabel}
        </button>
      ) : null}
    </div>
  );
}

function BlockFields({
  block,
  onChange,
  disabled,
}: {
  block: ResourceBlock;
  onChange: (next: ResourceBlock) => void;
  disabled?: boolean;
}) {
  switch (block.type) {
    case "paragraph":
      return (
        <TextArea
          ariaLabel="Paragraph text"
          rows={4}
          value={block.text}
          disabled={disabled}
          placeholder="Write a paragraph…"
          onChange={(text) => onChange({ ...block, text })}
        />
      );
    case "heading":
      return (
        <input
          className="app-input font-semibold"
          aria-label="Heading text"
          value={block.text}
          disabled={disabled}
          placeholder="Section heading"
          onChange={(event) => onChange({ ...block, text: event.target.value })}
        />
      );
    case "tip":
      return (
        <TextArea
          ariaLabel="Tip text"
          rows={2}
          value={block.text}
          disabled={disabled}
          placeholder="e.g. Save a store to get its new arrivals first."
          onChange={(text) => onChange({ ...block, text })}
        />
      );
    case "image":
      return (
        <div className="space-y-2">
          <ImageField value={block.url} disabled={disabled} onChange={(url) => onChange({ ...block, url })} />
          <input
            className="app-input"
            aria-label="Image caption"
            value={block.caption ?? ""}
            disabled={disabled}
            placeholder="Caption (optional) — also read aloud to people using screen readers"
            onChange={(event) => onChange({ ...block, caption: event.target.value })}
          />
        </div>
      );
    case "list":
      return (
        <RowList<string>
          items={block.items}
          disabled={disabled}
          itemName="point"
          addLabel="Add point"
          create={() => ""}
          onChange={(items) => onChange({ ...block, items })}
          render={(item, index, update) => (
            <input
              className="app-input"
              aria-label={`Point ${index + 1}`}
              value={item}
              disabled={disabled}
              placeholder={`Point ${index + 1}`}
              onChange={(event) => update(event.target.value)}
            />
          )}
        />
      );
    case "steps":
      return (
        <RowList<StepItem>
          items={block.items}
          disabled={disabled}
          itemName="step"
          addLabel="Add step"
          create={() => ({ title: "", text: "" })}
          onChange={(items) => onChange({ ...block, items })}
          render={(step, index, update) => (
            <div className="space-y-2 rounded-control border border-lineSoft bg-surfaceMuted/50 p-3">
              <div className="flex items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-semibold text-white">
                  {index + 1}
                </span>
                <input
                  className="app-input"
                  aria-label={`Step ${index + 1} title`}
                  value={step.title}
                  disabled={disabled}
                  placeholder="What to do, e.g. Open your store dashboard"
                  onChange={(event) => update({ ...step, title: event.target.value })}
                />
              </div>
              <TextArea
                ariaLabel={`Step ${index + 1} details`}
                rows={2}
                value={step.text}
                disabled={disabled}
                placeholder="Details (optional)"
                onChange={(text) => update({ ...step, text })}
              />
              <details className="text-[13px]" open={Boolean(step.imageUrl)}>
                <summary className="cursor-pointer text-textMuted hover:text-ink">Screenshot (optional)</summary>
                <div className="mt-2">
                  <ImageField
                    aspect="compact"
                    value={step.imageUrl ?? ""}
                    disabled={disabled}
                    onChange={(imageUrl) => update({ ...step, imageUrl })}
                  />
                </div>
              </details>
            </div>
          )}
        />
      );
    case "qa":
      return (
        <RowList<QaItem>
          items={block.items}
          disabled={disabled}
          itemName="question"
          addLabel="Add question"
          create={() => ({ q: "", a: "" })}
          onChange={(items) => onChange({ ...block, items })}
          render={(entry, index, update) => (
            <div className="space-y-2 rounded-control border border-lineSoft bg-surfaceMuted/50 p-3">
              <input
                className="app-input font-medium"
                aria-label={`Question ${index + 1}`}
                value={entry.q}
                disabled={disabled}
                placeholder="The question, as people would ask it"
                onChange={(event) => update({ ...entry, q: event.target.value })}
              />
              <TextArea
                ariaLabel={`Answer ${index + 1}`}
                rows={3}
                value={entry.a}
                disabled={disabled}
                placeholder="A clear, direct answer"
                onChange={(a) => update({ ...entry, a })}
              />
            </div>
          )}
        />
      );
  }
}

export function BlockEditor({
  blocks,
  onChange,
  allowed,
  issues,
  disabled = false,
}: {
  blocks: ResourceBlock[];
  onChange: (next: ResourceBlock[]) => void;
  allowed: ResourceBlockType[];
  issues: BlockIssue[];
  disabled?: boolean;
}) {
  const addBlock = (type: ResourceBlockType) => onChange([...blocks, createBlock(type)]);

  return (
    <div className="space-y-3">
      <FormattingHint />
      {blocks.length === 0 ? (
        <div className="rounded-card border border-dashed border-line px-4 py-6 text-center text-[13.5px] text-textMuted">
          Nothing here yet. Add the first block below.
        </div>
      ) : null}
      {blocks.map((block, index) => {
        const blockIssues = issues.filter((issue) => issue.index === index);
        return (
          <section
            key={index}
            aria-label={`${BLOCK_LABELS[block.type].label} block ${index + 1}`}
            className={clsx(
              "rounded-card border bg-surface",
              blockIssues.length > 0 ? "border-danger/50" : "border-line",
            )}
          >
            <header className="flex items-center justify-between gap-2 border-b border-lineSoft px-3 py-1.5">
              <p className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-textMuted">
                {BLOCK_LABELS[block.type].label}
                {!allowed.includes(block.type) ? (
                  <span className="ml-2 font-normal normal-case tracking-normal text-warning-text">
                    not usual for this type
                  </span>
                ) : null}
              </p>
              {!disabled ? (
                <div className="flex items-center gap-0.5">
                  <IconAction label={`Move block ${index + 1} up`} onClick={() => onChange(moveItem(blocks, index, index - 1))} disabled={index === 0}>
                    <ArrowUp className="size-4" aria-hidden />
                  </IconAction>
                  <IconAction
                    label={`Move block ${index + 1} down`}
                    onClick={() => onChange(moveItem(blocks, index, index + 1))}
                    disabled={index === blocks.length - 1}
                  >
                    <ArrowDown className="size-4" aria-hidden />
                  </IconAction>
                  <IconAction label={`Remove block ${index + 1}`} tone="danger" onClick={() => onChange(blocks.filter((_, i) => i !== index))}>
                    <Trash2 className="size-4" aria-hidden />
                  </IconAction>
                </div>
              ) : null}
            </header>
            <div className="p-3">
              <BlockFields
                block={block}
                disabled={disabled}
                onChange={(next) => onChange(blocks.map((entry, i) => (i === index ? next : entry)))}
              />
              {blockIssues.length > 0 ? (
                <ul className="mt-2 space-y-0.5">
                  {blockIssues.map((issue, issueIndex) => (
                    <li key={issueIndex} className="text-[12.5px] text-danger-text">
                      {issue.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        );
      })}
      {!disabled ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-card border border-dashed border-line px-3 py-2.5">
          <span className="mr-1 text-[12.5px] font-medium text-textMuted">Add</span>
          {allowed.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => addBlock(type)}
              title={BLOCK_LABELS[type].hint}
              className="inline-flex h-8 items-center gap-1 rounded-control border border-lineStrong bg-surface px-2.5 text-[13px] font-medium text-ink hover:bg-surfaceMuted"
            >
              <Plus className="size-3.5" aria-hidden />
              {BLOCK_LABELS[type].label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

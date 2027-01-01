import clsx from "clsx";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useState, type ReactNode } from "react";

import { moveItem } from "@/utils/resources/blocks";

/**
 * An ordered list you can rearrange by dragging the handle, or with the
 * up/down buttons (keyboard and touch, where dragging is awkward).
 *
 * Native drag and drop — no library — because the lists here are short and
 * the order is committed explicitly by the caller (`onChange` hands back the
 * new array; saving it is the page's decision).
 */
export function SortableList<T>({
  items,
  getId,
  onChange,
  renderItem,
  disabled = false,
  itemLabel,
  className,
}: {
  items: T[];
  getId: (item: T) => string;
  onChange: (next: T[]) => void;
  renderItem: (item: T, index: number) => ReactNode;
  disabled?: boolean;
  /** For the move buttons' accessible names, e.g. (item) => item.title. */
  itemLabel: (item: T) => string;
  className?: string;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const finishDrag = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  return (
    <ol className={clsx("space-y-2", className)}>
      {items.map((item, index) => {
        const label = itemLabel(item);
        return (
          <li
            key={getId(item)}
            draggable={!disabled}
            onDragStart={(event) => {
              setDragIndex(index);
              event.dataTransfer.effectAllowed = "move";
              // Firefox will not start a drag without data.
              event.dataTransfer.setData("text/plain", getId(item));
            }}
            onDragOver={(event) => {
              if (dragIndex === null) return;
              event.preventDefault();
              if (overIndex !== index) setOverIndex(index);
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragIndex !== null && dragIndex !== index) onChange(moveItem(items, dragIndex, index));
              finishDrag();
            }}
            onDragEnd={finishDrag}
            className={clsx(
              "flex items-center gap-2 rounded-card border bg-surface px-2 py-2 transition-colors",
              dragIndex === index ? "border-lineStrong opacity-50" : "border-line",
              overIndex === index && dragIndex !== null && dragIndex !== index && "border-accent ring-2 ring-accent/15",
            )}
          >
            {!disabled ? (
              <span
                className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-textSubtle hover:bg-navHover hover:text-ink active:cursor-grabbing"
                aria-hidden
                title="Drag to reorder"
              >
                <GripVertical className="size-4" />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">{renderItem(item, index)}</div>
            {!disabled ? (
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  className="inline-flex size-7 items-center justify-center rounded-md text-textMuted hover:bg-navHover hover:text-ink disabled:opacity-30 max-sm:size-10"
                  onClick={() => onChange(moveItem(items, index, index - 1))}
                  disabled={index === 0}
                  aria-label={`Move ${label} up`}
                  title="Move up"
                >
                  <ArrowUp className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="inline-flex size-7 items-center justify-center rounded-md text-textMuted hover:bg-navHover hover:text-ink disabled:opacity-30 max-sm:size-10"
                  onClick={() => onChange(moveItem(items, index, index + 1))}
                  disabled={index === items.length - 1}
                  aria-label={`Move ${label} down`}
                  title="Move down"
                >
                  <ArrowDown className="size-4" aria-hidden />
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

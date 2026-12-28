import { X } from "lucide-react";
import { useState } from "react";

import { LIMITS, addTags } from "@/utils/resources/resourceDraft";

/**
 * Tags as chips. Enter or a comma adds what was typed; Backspace in an empty
 * field removes the last chip. Tags are lowercased and hyphenated as they are
 * added, so what you see is exactly what is saved.
 */
export function TagInput({
  value,
  onChange,
  disabled = false,
  id,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  id?: string;
}) {
  const [text, setText] = useState("");
  const full = value.length >= LIMITS.tags;

  const commit = () => {
    if (!text.trim()) return;
    onChange(addTags(value, text));
    setText("");
  };

  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-control border border-lineStrong bg-surface px-2 py-1.5 focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15">
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex h-6 items-center gap-1 rounded-full bg-navSelected pl-2.5 pr-1 text-[12.5px] text-ink"
        >
          {tag}
          {!disabled ? (
            <button
              type="button"
              onClick={() => onChange(value.filter((entry) => entry !== tag))}
              className="inline-flex size-4 items-center justify-center rounded-full text-textMuted hover:bg-lineStrong hover:text-ink"
              aria-label={`Remove tag ${tag}`}
            >
              <X className="size-3" aria-hidden />
            </button>
          ) : null}
        </span>
      ))}
      <input
        id={id}
        className="h-6 min-w-[8rem] flex-1 bg-transparent text-sm text-textStrong outline-none placeholder:text-textSubtle disabled:cursor-not-allowed"
        value={text}
        disabled={disabled || full}
        placeholder={full ? `${LIMITS.tags} tags is the most` : value.length === 0 ? "Type a tag, press Enter" : "Add another"}
        onChange={(event) => {
          const next = event.target.value;
          if (next.includes(",")) {
            onChange(addTags(value, next));
            setText("");
          } else {
            setText(next);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Backspace" && !text && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={commit}
      />
    </div>
  );
}

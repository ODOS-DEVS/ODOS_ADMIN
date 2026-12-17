import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { NAV_GROUPS } from "@/components/layout/navigation";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";

type Command = {
  id: string;
  label: string;
  hint: string;
  to: string;
};

type CommandPaletteProps = {
  isOpen: boolean;
  onClose: () => void;
};

/**
 * Where a free-text query should land.
 *
 * The top bar's old search guessed a single destination from the shape of the
 * query and navigated straight there, which was wrong about as often as it was
 * right. Here the guesses are offered as choices instead, most likely first,
 * so a wrong guess costs an arrow key rather than a page load.
 */
function searchCommands(query: string): Command[] {
  const q = query.trim();
  if (!q) return [];

  const encoded = encodeURIComponent(q);
  const looksLikeOrder = /^#?(ord[-\s]?)?\d{3,}$/i.test(q) || /^ord/i.test(q);
  const looksLikeEmail = q.includes("@");

  const all: Command[] = [
    { id: "s-orders", label: `Orders matching “${q}”`, hint: "Search", to: `/orders?q=${encoded}` },
    { id: "s-products", label: `Products matching “${q}”`, hint: "Search", to: `/products?q=${encoded}` },
    { id: "s-customers", label: `Customers matching “${q}”`, hint: "Search", to: `/customers?q=${encoded}` },
    { id: "s-vendors", label: `Vendors matching “${q}”`, hint: "Search", to: `/vendors?q=${encoded}` },
  ];

  // Re-rank rather than filter: an order number is probably an order, but the
  // other three stay available underneath it.
  const first = looksLikeOrder ? "s-orders" : looksLikeEmail ? "s-customers" : null;
  if (!first) return all;
  return [...all.filter((c) => c.id === first), ...all.filter((c) => c.id !== first)];
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { canAccess } = useAdminPermissions();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const pages = useMemo<Command[]>(() => {
    const q = query.trim().toLowerCase();
    return NAV_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => canAccess(item.feature))
        .filter((item) => !q || item.label.toLowerCase().includes(q))
        .map((item) => ({
          id: `p-${item.to}`,
          label: item.label,
          hint: group.label,
          to: item.to,
        })),
    );
  }, [query, canAccess]);

  const searches = useMemo(() => searchCommands(query), [query]);
  const results = useMemo(() => [...pages, ...searches], [pages, searches]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setCursor(0);
    // Focus after paint so the dialog is in the tree when focus moves to it.
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [isOpen]);

  useEffect(() => setCursor(0), [query]);

  // Keep the highlighted row in view when arrowing past the fold.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  if (!isOpen) return null;

  const run = (command: Command) => {
    navigate(command.to);
    onClose();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((c) => (results.length ? (c + 1) % results.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((c) => (results.length ? (c - 1 + results.length) % results.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = results[cursor];
      if (target) run(target);
    }
  };

  let lastHint = "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-[12vh]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search and jump to"
        className="w-full max-w-xl overflow-hidden rounded-card border border-line bg-surface shadow-soft"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search orders, products, vendors"
            aria-label="Search orders, products, vendors"
            className="h-12 min-w-0 flex-1 bg-transparent text-section text-textStrong outline-none placeholder:text-textSubtle"
          />
          <kbd className="shrink-0 rounded border border-line px-1.5 py-0.5 text-micro text-textMuted">
            esc
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[52vh] overflow-y-auto py-1.5">
          {results.length === 0 ? (
            <p className="px-4 py-6 text-center text-body text-textMuted">
              Nothing matches “{query}”.
            </p>
          ) : (
            results.map((command, index) => {
              const showHint = command.hint !== lastHint;
              lastHint = command.hint;
              return (
                <div key={command.id}>
                  {showHint ? (
                    <p className="px-4 pb-1 pt-2 text-micro font-medium uppercase tracking-[0.06em] text-textSubtle">
                      {command.hint}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    data-index={index}
                    onMouseEnter={() => setCursor(index)}
                    onClick={() => run(command)}
                    className={`flex w-full items-center gap-3 px-4 py-2 text-left text-body transition ${
                      index === cursor ? "bg-surfaceMuted text-textStrong" : "text-ink2"
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">{command.label}</span>
                    {index === cursor ? (
                      <span aria-hidden className="shrink-0 text-micro text-textSubtle">
                        ↵
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

import clsx from "clsx";
import { MoreHorizontal } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type RowMenuItem = {
  key: string;
  label: string;
  icon?: ReactNode;
  tone?: "default" | "danger" | "success";
  disabled?: boolean;
  onSelect?: (event: React.MouseEvent<HTMLButtonElement>) => void;
};

const MENU_WIDTH = 224;

/**
 * The row's ⋯ menu. Rendered into a portal with fixed positioning so the
 * table's horizontal scroll container cannot clip it. Destructive items sit
 * last, after a divider.
 */
export function RowMenu({ items, label = "Row actions" }: { items: RowMenuItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const regular = items.filter((item) => item.tone !== "danger");
  const destructive = items.filter((item) => item.tone === "danger");

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuHeight = menuRef.current?.offsetHeight ?? 0;
    const below = rect.bottom + 4;
    const top =
      menuHeight && below + menuHeight > window.innerHeight - 8
        ? Math.max(8, rect.top - 4 - menuHeight)
        : below;
    const left = Math.min(Math.max(8, rect.right - MENU_WIDTH), window.innerWidth - MENU_WIDTH - 8);
    setPosition({ top, left });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const buttons = Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? [],
      );
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "ArrowDown" ? index + 1 : index - 1;
      buttons[(next + buttons.length) % buttons.length]?.focus();
    };
    const onScroll = () => close(false);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, close]);

  const renderItem = (item: RowMenuItem) => (
    <button
      key={item.key}
      type="button"
      role="menuitem"
      disabled={item.disabled}
      onClick={(event) => {
        event.stopPropagation();
        setOpen(false);
        item.onSelect?.(event);
      }}
      className={clsx(
        "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13.5px] transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
        item.tone === "danger"
          ? "text-danger-text hover:bg-danger-soft focus-visible:bg-danger-soft"
          : "text-ink hover:bg-navHover focus-visible:bg-navHover",
      )}
    >
      <span className={clsx("shrink-0 [&>svg]:size-4", item.tone === "danger" ? "" : "text-textMuted")} aria-hidden>
        {item.icon}
      </span>
      <span className="truncate">{item.label}</span>
    </button>
  );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className={clsx(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 max-sm:size-10",
          open && "bg-navHover text-ink",
        )}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={label}
              style={{ top: position?.top ?? -9999, left: position?.left ?? -9999, width: MENU_WIDTH }}
              className="fixed z-[60] animate-fade-in rounded-panel border border-line bg-surface p-1 shadow-overlay"
            >
              {regular.map(renderItem)}
              {destructive.length > 0 && regular.length > 0 ? (
                <div className="my-1 h-px bg-lineSoft" role="separator" />
              ) : null}
              {destructive.map(renderItem)}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

import clsx from "clsx";
import { Children, isValidElement, type ButtonHTMLAttributes, type MouseEvent, type ReactElement, type ReactNode } from "react";

import { RowMenu, type RowMenuItem } from "@/components/ui/RowMenu";

/** Width of one icon slot in a table action bar (height matches). */
export const TABLE_ACTION_SLOT_CLASS = "size-8 min-h-8 min-w-8 max-sm:size-10";

/** Use on actions columns in paginated directory tables (3 icon slots). */
export const TABLE_ACTIONS_COLUMN_CLASS = "w-[3.5rem] text-right";

/** Actions column when up to four icon slots are shown (e.g. application queue). */
export const TABLE_ACTIONS_COLUMN_CLASS_WIDE = "w-[3.5rem] text-right";

/** Actions column for two icon slots (e.g. markets edit/disable). */
export const TABLE_ACTIONS_COLUMN_CLASS_NARROW = "w-[5.25rem] text-right";

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  tone?: "default" | "danger" | "success";
};

const toneClasses = {
  default: "text-textMuted hover:bg-navHover hover:text-ink",
  danger: "text-textMuted hover:bg-danger-soft hover:text-danger-text",
  success: "text-textMuted hover:bg-success-soft hover:text-success-text",
};

export function IconButton({
  label,
  tone = "default",
  className,
  children,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={clsx(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-control transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25 max-sm:size-10",
        toneClasses[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

type TableActionBarProps = {
  children: ReactNode;
  className?: string;
};

/**
 * A row's actions. One action stays an inline icon; two or more collapse into
 * a labelled ⋯ menu (every action stays reachable, destructive ones last).
 */
export function TableActionBar({ children, className }: TableActionBarProps) {
  const nodes = Children.toArray(children).filter(Boolean);

  if (nodes.length <= 1) {
    return (
      <div className={clsx("table-action-bar", className)} role="group" aria-label="Row actions" data-slots={nodes.length}>
        {children}
      </div>
    );
  }

  const menuItems: RowMenuItem[] = [];
  const inline: ReactNode[] = [];
  nodes.forEach((node, index) => {
    if (isValidElement(node) && node.type === TableActionBarItem) {
      const props = (node as ReactElement<IconButtonProps>).props;
      menuItems.push({
        key: String(node.key ?? index),
        label: props.label,
        icon: props.children,
        // Green "positive" actions read as plain items in a menu.
        tone: props.tone === "danger" ? "danger" : "default",
        disabled: props.disabled,
        onSelect: props.onClick
          ? (event) => props.onClick?.(event as MouseEvent<HTMLButtonElement>)
          : undefined,
      });
    } else {
      inline.push(node);
    }
  });

  return (
    <div className={clsx("table-action-bar", className)} role="group" aria-label="Row actions">
      {inline}
      <RowMenu items={menuItems} />
    </div>
  );
}

export function TableActionBarItem({
  label,
  tone = "default",
  className,
  children,
  ...rest
}: IconButtonProps) {
  return (
    <IconButton
      label={label}
      tone={tone}
      className={clsx(
        TABLE_ACTION_SLOT_CLASS,
        "table-action-bar__item shrink-0",
        className,
      )}
      {...rest}
    >
      {children}
    </IconButton>
  );
}

/** Right-aligns a action bar inside an actions table column. */
export function TableActionsCell({ children }: { children: ReactNode }) {
  return <div className="flex justify-end">{children}</div>;
}

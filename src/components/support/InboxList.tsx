import { Mail, MessageCircle } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";

import { EmptyState } from "@/components/ui/EmptyState";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  formatListTime,
  INBOX_FILTERS,
  waitedFor,
  type InboxChannel,
  type InboxFilter,
  type InboxItem,
} from "@/components/support/inbox";

export function InboxList({
  items,
  counts,
  search,
  onSearch,
  searchRef,
  filter,
  onFilter,
  channel,
  onChannel,
  selectedKey,
  onSelect,
}: {
  items: InboxItem[];
  counts: Record<InboxFilter, number>;
  search: string;
  onSearch: (value: string) => void;
  searchRef: RefObject<HTMLDivElement | null>;
  filter: InboxFilter;
  onFilter: (value: InboxFilter) => void;
  channel: InboxChannel;
  onChannel: (value: InboxChannel) => void;
  selectedKey: string | null;
  onSelect: (item: InboxItem) => void;
}) {
  const isSearching = Boolean(search.trim());
  return (
    <>
      <div className="border-b border-lineSoft px-3 pt-2.5">
        <div ref={searchRef} className="flex items-center gap-2">
          <SearchInput
            className="!h-8 min-w-0 flex-1 max-sm:!h-11"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search everything"
            aria-label="Search every conversation"
          />
          <select
            className="app-select !h-8 !w-auto !pl-2.5 !pr-7 !text-[13px] max-sm:!h-11"
            aria-label="Which conversations"
            value={channel}
            onChange={(event) => onChannel(event.target.value as InboxChannel)}
          >
            <option value="all">Everyone</option>
            <option value="mine">Mine</option>
            <option value="chat">Chats</option>
            <option value="email">Emails</option>
          </select>
        </div>
        {isSearching ? (
          <p className="flex h-9 items-center text-[12.5px] text-textMuted">
            {items.length === 1 ? "1 conversation found" : `${items.length} conversations found`}
          </p>
        ) : (
          <div className="flex justify-between gap-x-2 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Filter conversations">
            {INBOX_FILTERS.map(({ value, label, showsCount }) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={filter === value}
                title={value === "set_aside" ? "Spam and automatic emails" : undefined}
                onClick={() => onFilter(value)}
                className={`inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap border-b-2 text-[12.5px] font-medium transition-colors max-sm:h-11 ${
                  filter === value ? "border-ink text-ink" : "border-transparent text-textMuted hover:text-ink"
                }`}
              >
                {label}
                {showsCount ? <span className="font-normal tabular-nums">{counts[value]}</span> : null}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {items.length === 0 ? (
          <EmptyState
            title={isSearching ? "Nothing found" : filter === "waiting_on_admin" ? "Everyone has been answered" : "Nothing here"}
            description={
              isSearching
                ? "Try a name, an email address or a word from the message."
                : filter === "waiting_on_admin"
                  ? "New chats and emails appear here by themselves."
                  : "Conversations move here as they are answered, resolved or set aside."
            }
          />
        ) : (
          <ul className="divide-y divide-lineSoft">
            {items.map((item) => (
              <InboxRow
                key={item.key}
                item={item}
                isSelected={item.key === selectedKey}
                onSelect={() => onSelect(item)}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function InboxRow({ item, isSelected, onSelect }: { item: InboxItem; isSelected: boolean; onSelect: () => void }) {
  const rowRef = useRef<HTMLButtonElement>(null);
  const Icon = item.kind === "email" ? Mail : MessageCircle;
  const isWaiting = !item.setAside && Boolean(item.waitingSince);

  // Moving with the keyboard must not leave the chosen row out of sight.
  useEffect(() => {
    if (isSelected) rowRef.current?.scrollIntoView({ block: "nearest" });
  }, [isSelected]);

  return (
    <li>
      <button
        ref={rowRef}
        type="button"
        onClick={onSelect}
        aria-current={isSelected}
        className={`flex w-full gap-2.5 px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-accent/20 max-sm:py-3 ${
          isSelected ? "bg-navSelected" : "hover:bg-surfaceMuted"
        }`}
      >
        <Icon className="mt-[3px] size-3.5 shrink-0 text-textMuted" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-[13px] leading-5 text-ink ${item.unread > 0 ? "font-semibold" : "font-medium"}`}>
              {item.unread > 0 ? <span className="mr-1.5 inline-block size-1.5 rounded-full bg-accent align-middle" aria-hidden /> : null}
              {item.name}
              <span className="sr-only">
                , {item.kind}
                {item.unread > 0 ? `, ${item.unread} unread` : ""}
              </span>
            </span>
            <span
              className={`shrink-0 text-xs tabular-nums ${isWaiting ? "font-medium text-warning-text" : "text-textMuted"}`}
              title={isWaiting ? "How long they have waited for us" : undefined}
            >
              {isWaiting && item.waitingSince ? waitedFor(item.waitingSince) : formatListTime(item.at)}
            </span>
          </span>
          <span className="flex items-baseline justify-between gap-2 text-[12.5px] leading-[18px]">
            <span className="min-w-0 truncate text-textMuted">
              {item.kind === "email" ? <span className="text-ink2">{item.about} </span> : null}
              {item.preview}
            </span>
            <span className="max-w-[5rem] shrink-0 truncate text-xs text-textMuted" title={item.assigneeName ? `With ${item.assigneeName}` : undefined}>
              {item.setAside === "automatic" ? "Automatic" : item.assigneeName?.split(" ")[0]}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

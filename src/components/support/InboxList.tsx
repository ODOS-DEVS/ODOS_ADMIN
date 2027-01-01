import { Mail, Store, UserRound } from "lucide-react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/ui/EmptyState";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  formatListTime,
  INBOX_FILTERS,
  STATUS_DOT,
  waitedFor,
  type InboxChannel,
  type InboxFilter,
  type InboxItem,
} from "@/components/support/inbox";

const CHANNELS: Array<{ value: InboxChannel; label: string }> = [
  { value: "all", label: "Everything" },
  { value: "chat", label: "Chats" },
  { value: "email", label: "Emails" },
];

export function InboxList({
  items,
  counts,
  isEmptyInbox,
  search,
  onSearch,
  filter,
  onFilter,
  channel,
  onChannel,
  mineOnly,
  onMineOnly,
  selectedKey,
  onSelect,
}: {
  items: InboxItem[];
  counts: Record<InboxFilter, number>;
  isEmptyInbox: boolean;
  search: string;
  onSearch: (value: string) => void;
  filter: InboxFilter;
  onFilter: (value: InboxFilter) => void;
  channel: InboxChannel;
  onChannel: (value: InboxChannel) => void;
  mineOnly: boolean;
  onMineOnly: (value: boolean) => void;
  selectedKey: string | null;
  onSelect: (item: InboxItem) => void;
}) {
  return (
    <>
      <div className="px-4 pt-3">
        <SearchInput
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Search by person, subject or message"
          aria-label="Search the support inbox"
        />
        <div className="mt-2.5 flex items-center justify-between gap-3">
          <div role="group" aria-label="Show" className="flex gap-1">
            {CHANNELS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={channel === option.value}
                onClick={() => onChannel(option.value)}
                className={`h-8 rounded-control px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 max-sm:h-11 ${
                  channel === option.value ? "bg-navSelected text-ink" : "text-textMuted hover:bg-navHover hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-[13px] text-ink2 max-sm:min-h-11">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(event) => onMineOnly(event.target.checked)}
              className="size-4 accent-accent"
            />
            Mine
          </label>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-4" role="tablist" aria-label="Filter conversations">
          {INBOX_FILTERS.filter(({ value }) => value !== "set_aside" || counts.set_aside || filter === value).map(
            ({ value, label }) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={filter === value}
                onClick={() => onFilter(value)}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[13px] font-medium transition-colors ${
                  filter === value ? "border-ink text-ink" : "border-transparent text-textMuted hover:text-ink"
                }`}
              >
                {label}
                <span className="text-[12.5px] font-normal tabular-nums">{counts[value]}</span>
              </button>
            ),
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto border-t border-lineSoft">
        {items.length === 0 ? (
          <EmptyState
            title={isEmptyInbox ? "No conversations yet" : "Nothing matches"}
            description={
              isEmptyInbox
                ? "When somebody writes to ODOS support in the app or by email, it appears here for everyone on the team."
                : "Try another filter or search."
            }
          />
        ) : (
          <div className="divide-y divide-lineSoft">
            {items.map((item) => (
              <InboxRow
                key={item.key}
                item={item}
                isSelected={item.key === selectedKey}
                onSelect={() => onSelect(item)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function InboxRow({ item, isSelected, onSelect }: { item: InboxItem; isSelected: boolean; onSelect: () => void }) {
  const Icon = item.kind === "email" ? Mail : item.isVendor ? Store : UserRound;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={isSelected}
      className={`relative block w-full pl-4 text-left transition-colors ${
        isSelected ? "bg-navSelected" : "hover:bg-surfaceMuted"
      }`}
    >
      <span
        className={`absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full ${item.setAside ? "bg-neutral" : STATUS_DOT[item.status]}`}
      />
      <span className="flex items-start gap-3 py-2.5 pr-4">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-navSelected text-ink2">
          <Icon className="size-[14px]" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <Line end={formatListTime(item.at)}>
            <span className={`truncate text-[13.5px] text-ink ${item.unread > 0 ? "font-semibold" : "font-medium"}`}>
              {item.name}
            </span>
            {item.kind === "email" ? (
              <span className="shrink-0 rounded-chip border border-line bg-surface px-1.5 text-[11.5px] leading-[18px] text-ink2">
                Email
              </span>
            ) : null}
          </Line>
          <span className="mt-0.5 block truncate text-[12.5px] text-ink2">{item.about}</span>
          <Line
            end={
              item.unread > 0 ? (
                <span className="inline-flex items-center gap-1 font-medium tabular-nums text-ink">
                  <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                  {item.unread}
                  <span className="sr-only"> unread</span>
                </span>
              ) : null
            }
          >
            <span className="truncate text-[12.5px] text-textMuted">{item.preview}</span>
          </Line>
          <RowFooter item={item} />
        </span>
      </span>
    </button>
  );
}

function RowFooter({ item }: { item: InboxItem }) {
  const facts = item.setAside
    ? [item.setAside === "spam" ? "Spam" : "Automatic email"]
    : [
        item.waitingSince ? `Waiting ${waitedFor(item.waitingSince)}` : null,
        item.assigneeName ? `With ${item.assigneeName}` : item.kind === "email" ? "With nobody yet" : null,
      ].filter(Boolean);
  return facts.length ? <span className="mt-1 block truncate text-xs text-textMuted">{facts.join(", ")}</span> : null;
}

function Line({ children, end }: { children: ReactNode; end: ReactNode }) {
  return (
    <span className="mt-0.5 flex items-center justify-between gap-2 first:mt-0">
      <span className="flex min-w-0 items-center gap-2">{children}</span>
      <span className="shrink-0 text-xs text-textMuted">{end}</span>
    </span>
  );
}

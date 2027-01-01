import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";
import type { ReactNode } from "react";

import { STATUS_DOT, STATUS_LABEL, waitedFor, type InboxItem } from "@/components/support/inbox";
import type { SupportDesk } from "@/api/supportEmailApi";

const stepButton =
  "flex size-8 items-center justify-center rounded-control text-ink2 hover:bg-navHover hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 disabled:opacity-35 disabled:hover:bg-transparent max-sm:size-11";

function statusOf(item: InboxItem) {
  if (item.setAside) return item.setAside === "spam" ? "Spam" : "Automatic email";
  return item.waitingSince ? `Waiting ${waitedFor(item.waitingSince)}` : STATUS_LABEL[item.status];
}

/** The top of an open conversation: who it is, where it stands and who has it. */
export function ConversationHeader({
  item,
  title,
  detail,
  onBack,
  onPrevious,
  onNext,
  people,
  onAssign,
  assignableTo,
  children,
}: {
  item: InboxItem;
  title: string;
  detail: string;
  onBack: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  people: SupportDesk["people"];
  onAssign: (adminId: string) => void;
  /** Everyone, only me, or nobody. */
  assignableTo: (personId: string) => boolean;
  /** Buttons on the right. */
  children: ReactNode;
}) {
  const choices = people.filter((person) => assignableTo(person.id) || person.id === item.assigneeId);
  const canChange = people.some((person) => person.id !== item.assigneeId && assignableTo(person.id));
  const isListed = people.some((person) => person.id === item.assigneeId);

  return (
    <div className="border-b border-lineSoft px-3 py-2 sm:px-4">
      <div className="flex items-center gap-1">
        <button type="button" onClick={onBack} aria-label="All conversations" className={`-ml-2 lg:hidden ${stepButton}`}>
          <ArrowLeft className="size-4" aria-hidden />
        </button>
        <h2 title={title} className="min-w-0 flex-1 truncate text-[14.5px] font-semibold leading-6 text-ink">
          {title}
        </h2>
        <button type="button" onClick={onPrevious} disabled={!onPrevious} aria-label="Previous conversation" title="Previous (K)" className={stepButton}>
          <ChevronUp className="size-4" aria-hidden />
        </button>
        <button type="button" onClick={onNext} disabled={!onNext} aria-label="Next conversation" title="Next (J)" className={stepButton}>
          <ChevronDown className="size-4" aria-hidden />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px]">
        <span className="inline-flex shrink-0 items-center gap-1.5 text-ink">
          <span className={`size-[7px] rounded-full ${item.setAside ? "bg-neutral" : STATUS_DOT[item.status]}`} aria-hidden />
          {statusOf(item)}
        </span>
        <span title={detail} className="min-w-0 flex-1 basis-32 truncate text-textMuted">
          {detail}
        </span>
        <span className="flex min-w-0 shrink-0 items-center gap-1 max-sm:w-full">
          {canChange ? (
            <select
              aria-label="Who answers this"
              title="Who answers this"
              className="app-select !h-8 !w-auto min-w-0 max-w-[10rem] !pl-2.5 !pr-7 !text-[13px] max-sm:!h-11 max-sm:!max-w-none max-sm:flex-1"
              value={item.assigneeId ?? ""}
              onChange={(event) => event.target.value && onAssign(event.target.value)}
            >
              {isListed ? null : <option value={item.assigneeId ?? ""}>{item.assigneeName ?? "Nobody yet"}</option>}
              {choices.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          ) : item.assigneeName ? (
            <span className="truncate text-textMuted">With {item.assigneeName}</span>
          ) : null}
          {children}
        </span>
      </div>
    </div>
  );
}

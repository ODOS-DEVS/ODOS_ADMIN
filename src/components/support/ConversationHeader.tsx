import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import { STATUS_DOT, STATUS_LABEL, type InboxItem } from "@/components/support/inbox";
import type { SupportDesk } from "@/api/supportEmailApi";

/** The top of an open conversation: who it is, where it stands and who has it. */
export function ConversationHeader({
  item,
  title,
  detail,
  onBack,
  people,
  onAssign,
  assignableTo,
  children,
}: {
  item: InboxItem;
  title: string;
  detail: string;
  onBack: () => void;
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

  const status = (
    <span className="inline-flex items-center gap-2 text-[13px] text-ink">
      <span className={`size-[7px] rounded-full ${item.setAside ? "bg-neutral" : STATUS_DOT[item.status]}`} aria-hidden />
      {item.setAside ? (item.setAside === "spam" ? "Spam" : "Automatic email") : STATUS_LABEL[item.status]}
    </span>
  );

  return (
    <div className="border-b border-lineSoft px-4 py-3 sm:px-5">
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-sm font-medium text-ink2 hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20"
        >
          <ArrowLeft className="size-4" aria-hidden />
          All conversations
        </button>
        {status}
      </div>
      <h2 className="font-display text-lg font-semibold leading-6 text-ink [overflow-wrap:anywhere]">{title}</h2>
      <p className="mt-0.5 text-[13px] text-textMuted [overflow-wrap:anywhere]">{detail}</p>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 max-sm:flex-nowrap max-sm:gap-x-2 text-[13px]">
        <span className="max-lg:hidden">{status}</span>
        {canChange ? (
          <label className="inline-flex min-w-0 items-center gap-2 text-textMuted max-sm:flex-1">
            <span className="max-sm:sr-only">With</span>
            <select
              className="app-select h-8 w-auto min-w-0 max-w-[13rem] py-0 text-[13px] max-sm:h-11 max-sm:w-full max-sm:max-w-none"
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
          </label>
        ) : item.assigneeName ? (
          <span className="min-w-0 truncate text-textMuted">With {item.assigneeName}</span>
        ) : null}
        <span className="ml-auto flex shrink-0 items-center gap-2 max-sm:gap-1">{children}</span>
      </div>
    </div>
  );
}

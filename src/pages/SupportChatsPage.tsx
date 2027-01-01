import { Clock, Inbox, Mail, MessageSquareMore } from "lucide-react";

import { getSupportChatThreads } from "@/api/chatApi";
import { getSupportDesk, getSupportEmails, type SupportDesk } from "@/api/supportEmailApi";
import { BriefSectionPage } from "@/components/admin/BriefSectionPage";
import { chatItem, emailItem, formatWait, waitedFor } from "@/components/support/inbox";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { ADMIN_BRIEF_SECTIONS } from "@/utils/adminSections";

async function loadSupport(token: string) {
  const [chats, emails, desk] = await Promise.all([
    getSupportChatThreads(token),
    getSupportEmails(token),
    getSupportDesk(token),
  ]);
  const open = [...chats.map(chatItem), ...emails.map(emailItem)].filter(
    (item) => item.setAside === null && item.status !== "resolved",
  );
  const waiting = open.filter((item) => item.status === "waiting_on_admin");
  const longest = waiting.flatMap((item) => item.waitingSince ?? []).sort()[0];
  return {
    desk,
    openChats: open.filter((item) => item.kind === "chat").length,
    openEmails: open.filter((item) => item.kind === "email").length,
    waiting: waiting.length,
    longestWait: longest ? waitedFor(longest) : "None",
  };
}

export function SupportChatsPage() {
  return (
    <BriefSectionPage
      config={ADMIN_BRIEF_SECTIONS.supportChats}
      load={loadSupport}
      getMeta={(support) => `${support.waiting} waiting on us`}
    >
      {(support) => (
        <>
          <div className="kpi-strip">
            <StatCard label="Waiting on us" value={String(support.waiting)} icon={Clock} />
            <StatCard label="Longest wait" value={support.longestWait} icon={Inbox} />
            <StatCard label="Open chats" value={String(support.openChats)} icon={MessageSquareMore} />
            <StatCard label="Open emails" value={String(support.openEmails)} icon={Mail} />
          </div>
          <SectionCard compact title="Who is answering">
            <PeopleTable people={support.desk.people} />
          </SectionCard>
        </>
      )}
    </BriefSectionPage>
  );
}

function PeopleTable({ people }: { people: SupportDesk["people"] }) {
  if (!people.length) {
    return (
      <p className="text-sm text-textMuted">
        Nobody can answer support messages yet. Give someone the Customer Support Manager role under Administrators.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] text-left text-[13.5px]">
        <thead className="text-[12.5px] text-textMuted">
          <tr>
            <th className="py-2 pr-4 font-medium">Person</th>
            <th className="py-2 pr-4 text-right font-medium">Open now</th>
            <th className="py-2 pr-4 text-right font-medium">Emails answered, 30 days</th>
            <th className="py-2 text-right font-medium">Usual email reply</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-lineSoft border-t border-lineSoft tabular-nums">
          {people.map((person) => (
            <tr key={person.id}>
              <td className="py-2.5 pr-4 font-medium text-ink">{person.name}</td>
              <td className="py-2.5 pr-4 text-right text-ink">{person.openConversations}</td>
              <td className="py-2.5 pr-4 text-right text-ink">{person.replies}</td>
              <td className="py-2.5 text-right text-ink">
                {person.typicalReplySeconds === null ? "None yet" : formatWait(person.typicalReplySeconds)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

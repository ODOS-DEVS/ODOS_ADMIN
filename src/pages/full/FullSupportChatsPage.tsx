import { ArrowLeft, Check, RefreshCw, RotateCcw, ShieldAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ChatConversation } from "@/components/support/ChatConversation";
import { ConversationHeader } from "@/components/support/ConversationHeader";
import { EmailConversation } from "@/components/support/EmailConversation";
import { newDraft, type EmailDraft } from "@/components/support/EmailReplyBox";
import {
  chatItem,
  emailItem,
  formatWait,
  inFilter,
  INBOX_FILTERS,
  itemKey,
  newestFirst,
  waitedFor,
  type InboxChannel,
  type InboxFilter,
} from "@/components/support/inbox";
import { InboxList } from "@/components/support/InboxList";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { LiveIndicator } from "@/components/ui/LiveIndicator";
import { LoadingState } from "@/components/ui/LoadingState";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useAdminRealtime } from "@/hooks/useAdminRealtime";
import { useQueueSearchParams } from "@/hooks/useQueueSearchParams";
import { useSupportChats } from "@/hooks/useSupportChats";
import { useSupportEmails } from "@/hooks/useSupportEmails";
import { formatDateTime } from "@/utils/format";

const CONNECTION = {
  connected: { label: "Live", tone: "success" },
  connecting: { label: "Reconnecting", tone: "warning" },
  disconnected: { label: "Offline", tone: "danger" },
} as const;

/** Chats from the app and emails to support, in one list. */
export function FullSupportChatsPage() {
  const navigate = useNavigate();
  const { adminUser } = useAdminAuth();
  const { connectionState } = useAdminRealtime();
  const { can } = useAdminPermissions();
  const canReply = can("support.respond");
  const canManage = can("support.manage");

  const { query: search, setQuery: setSearch, statusFilter, setStatusFilter } = useQueueSearchParams({
    statusValues: INBOX_FILTERS.map((option) => option.value),
  });
  const filter = statusFilter as InboxFilter;
  const [channel, setChannel] = useState<InboxChannel>("all");
  const [mineOnly, setMineOnly] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // Opened from another conversation. It may be too old to be in the list until it has loaded.
  const [linkedKey, setLinkedKey] = useState<string | null>(null);
  // Below `lg` the list and the open conversation take turns filling the card.
  const [phonePane, setPhonePane] = useState<"list" | "thread">("list");
  const threadPaneRef = useRef<HTMLElement>(null);
  const [chatDrafts, setChatDrafts] = useState<Record<string, string>>({});
  const [emailDrafts, setEmailDrafts] = useState<Record<string, EmailDraft>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openId = (kind: "chat" | "email") =>
    selectedKey?.startsWith(`${kind}:`) ? selectedKey.slice(kind.length + 1) : null;
  const chats = useSupportChats(openId("chat"), canReply);
  const emails = useSupportEmails(openId("email"), search);
  const { load: loadChats } = chats;
  const { load: loadEmails } = emails;

  const load = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      await Promise.all([loadChats(), loadEmails()]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load the support inbox.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [loadChats, loadEmails]);

  useEffect(() => {
    void load();
  }, [load]);

  const all = useMemo(
    () => [...chats.threads.map(chatItem), ...emails.threads.map(emailItem)].sort(newestFirst),
    [chats.threads, emails.threads],
  );
  const foundByServer = useMemo(() => emails.found.map(emailItem), [emails.found]);

  // Answering moves a conversation out of "Waiting on us". The open one stays listed until
  // another is chosen, so the screen never swaps to somebody else mid-conversation.
  const inChannel = (item: { kind: string; assigneeId: string | null }) =>
    (channel === "all" || item.kind === channel) && (!mineOnly || item.assigneeId === adminUser?.id);
  const pool = all.filter(inChannel);
  const term = search.trim().toLowerCase();
  const listed = pool.filter(
    (item) => (inFilter(item, filter) || item.key === selectedKey) && (!term || item.searchText.includes(term)),
  );
  const listedKeys = new Set(listed.map((item) => item.key));
  const visible = term
    ? [
        ...listed,
        ...foundByServer.filter((item) => !listedKeys.has(item.key) && inChannel(item) && inFilter(item, filter)),
      ].sort(newestFirst)
    : listed;

  const counts = Object.fromEntries(
    INBOX_FILTERS.map(({ value }) => [value, pool.filter((item) => inFilter(item, value)).length]),
  ) as Record<InboxFilter, number>;

  // A filter or search that leaves the open conversation out moves on to the first one listed.
  const firstKey = visible[0]?.key ?? null;
  const isSelectedVisible = visible.some((item) => item.key === selectedKey);
  useEffect(() => {
    const isOpeningLink = linkedKey !== null && selectedKey === linkedKey;
    if (!isLoading && !isSelectedVisible && !isOpeningLink) setSelectedKey(firstKey);
  }, [firstKey, isLoading, isSelectedVisible, linkedKey, selectedKey]);

  function choose(key: string, { isLinked = false } = {}) {
    setLinkedKey(isLinked ? key : null);
    setSelectedKey(key);
    setPhonePane("thread");
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => threadPaneRef.current?.scrollIntoView({ block: "start" }));
    }
  }

  function clearSelectionFor(change: () => void) {
    setLinkedKey(null);
    setSelectedKey(null);
    change();
  }

  if (isLoading) return <LoadingState label="Loading the support inbox..." />;
  if (error) return <ErrorState description={error} onRetry={() => void load()} />;

  const selected =
    visible.find((item) => item.key === selectedKey) ?? all.find((item) => item.key === selectedKey) ?? null;
  const open = all.filter((item) => item.setAside === null && item.status !== "resolved");
  const waiting = open.filter((item) => item.status === "waiting_on_admin");
  const longest = waiting
    .map((item) => item.waitingSince)
    .filter((since): since is string => Boolean(since))
    .sort()[0];
  const mailbox = emails.desk?.mailbox;
  const people = emails.desk?.people ?? [];
  const figures = [
    { label: "Open", value: open.length },
    { label: "Waiting on us", value: waiting.length },
    { label: "Longest wait", value: longest ? waitedFor(longest) : "None" },
    {
      label: "Usual email reply",
      value: emails.desk?.typicalReplySeconds == null ? "No replies yet" : formatWait(emails.desk.typicalReplySeconds),
    },
  ];
  const emailDetail = selected?.kind === "email" ? emails.details[selected.id] : undefined;
  const selectedEmail = selected?.kind === "email" ? (emailDetail?.thread ?? emails.threads.find((t) => t.id === selected.id)) : undefined;
  const isResolved = selected?.status === "resolved";

  async function sendEmail(threadId: string) {
    const draft = emailDrafts[threadId];
    const shown = emails.details[threadId]?.thread;
    if (!draft || !shown) return;
    const outcome = await emails.reply(threadId, {
      ...draft,
      body: draft.body.trim(),
      seenCount: shown.messageCount,
    });
    if (outcome === "failed") return; // The same key goes again, so it can't be sent twice.
    setEmailDrafts((current) => ({
      ...current,
      [threadId]: outcome === "kept" ? newDraft() : { ...draft, clientKey: newDraft().clientKey },
    }));
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => navigate("/support-chats")}
            className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-sm font-medium text-ink2 hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 sm:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Brief overview
          </button>
          <h1 className="font-display text-[22px] font-semibold leading-7 tracking-[-0.01em] text-ink sm:text-[26px] sm:leading-8">
            Support inbox
          </h1>
          <p className="mt-1 max-w-[70ch] text-sm text-textMuted">
            Chats from the app and emails to {mailbox?.address ?? "support"}, in one place.
          </p>
        </div>
        <div className="admin-header-actions">
          <div className="px-1">
            <LiveIndicator {...CONNECTION[connectionState]} />
          </div>
          <Button
            variant="ghost"
            className="max-sm:hidden"
            leftIcon={<ArrowLeft className="size-4" />}
            onClick={() => navigate("/support-chats")}
          >
            Brief overview
          </Button>
          <Button
            variant="secondary"
            leftIcon={<RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />}
            onClick={() => void load()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {mailbox?.problem ? (
        <InlineAlert tone="warning">
          {mailbox.problem} Nothing is lost: new emails are still in the support Gmail
          {mailbox.problemSince ? `, since ${formatDateTime(mailbox.problemSince)}` : ""}, and will appear here once it
          is fixed.
        </InlineAlert>
      ) : mailbox && !mailbox.connected ? (
        <InlineAlert>Email isn't connected yet, so only chats appear here. Emails are in the support Gmail.</InlineAlert>
      ) : null}

      <div className="kpi-strip">
        {figures.map((figure) => (
          <div key={figure.label} className="min-w-0 bg-surface px-4 py-3">
            <p className="text-[13px] font-medium text-textMuted">{figure.label}</p>
            <p className="figure mt-1 truncate text-[22px] font-semibold leading-7 text-ink">{figure.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 overflow-hidden rounded-card border border-line bg-surface lg:h-[max(640px,calc(100dvh-var(--topbar-h)-3rem))] lg:grid-cols-[360px,minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <section
          aria-label="Conversations"
          className={`flex min-h-[420px] min-w-0 flex-col lg:min-h-0 lg:border-r lg:border-line ${phonePane === "thread" ? "max-lg:hidden" : ""}`}
        >
          <InboxList
            items={visible}
            counts={counts}
            isEmptyInbox={all.length === 0}
            search={search}
            onSearch={(value) => {
              setLinkedKey(null);
              setSearch(value);
            }}
            filter={filter}
            onFilter={(value) => clearSelectionFor(() => setStatusFilter(value))}
            channel={channel}
            onChannel={setChannel}
            mineOnly={mineOnly}
            onMineOnly={setMineOnly}
            selectedKey={selectedKey}
            onSelect={(item) => choose(item.key)}
          />
        </section>

        {/* Phones: the conversation fills the screen under the top bar, so the reply box
            stays at the bottom and the messages scroll on their own. */}
        <section
          ref={threadPaneRef}
          aria-label="Conversation"
          className={`flex min-w-0 scroll-mt-[calc(var(--topbar-h)+0.5rem)] flex-col max-lg:h-[calc(100dvh-var(--topbar-h)-1rem)] lg:min-h-0 ${phonePane === "list" ? "max-lg:hidden" : ""}`}
        >
          {!selected && selectedKey && selectedKey === linkedKey ? (
            emails.openError ? (
              <ErrorState description={emails.openError} onRetry={() => void emails.open(openId("email") ?? "")} />
            ) : (
              <LoadingState label="Opening the email..." />
            )
          ) : !selected ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState title="Choose a conversation" description="Pick one on the left to read and answer it." />
            </div>
          ) : (
            <>
              <ConversationHeader
                item={selected}
                title={selected.kind === "email" ? selected.about : selected.name}
                detail={
                  selected.kind === "email"
                    ? [selected.name, selectedEmail?.customerEmail].filter((v, i, list) => v && list.indexOf(v) === i).join(", ")
                    : selected.about
                }
                onBack={() => setPhonePane("list")}
                people={people}
                assignableTo={(personId) => canManage || (canReply && personId === adminUser?.id)}
                onAssign={(adminId) =>
                  void (selected.kind === "chat"
                    ? chats.assign(selected.id, adminId)
                    : emails.assign(selected.id, adminId, people.find((person) => person.id === adminId)?.name ?? "them"))
                }
              >
                {selected.kind === "chat" ? (
                  <Button variant="ghost" className="!h-8 max-sm:!h-11" onClick={() => navigate(`/support-chats/full/${selected.id}`)}>
                    Details
                  </Button>
                ) : canReply ? (
                  <Button
                    variant="ghost"
                    className="!h-8 max-sm:!h-11"
                    leftIcon={<ShieldAlert className="size-4" aria-hidden />}
                    onClick={() => void emails.setSpam(selected.id, !selected.setAside)}
                  >
                    {selected.setAside ? "Move to inbox" : <span className="max-sm:sr-only">Spam</span>}
                  </Button>
                ) : null}
                {canManage && !selected.setAside ? (
                  <Button
                    variant="secondary"
                    className="!h-8 max-sm:!h-11"
                    leftIcon={isResolved ? <RotateCcw className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
                    onClick={() => {
                      const next = isResolved ? "waiting_on_admin" : "resolved";
                      void (selected.kind === "chat" ? chats : emails).setStatus(selected.id, next);
                    }}
                  >
                    {isResolved ? "Reopen" : "Resolve"}
                  </Button>
                ) : null}
              </ConversationHeader>

              {selected.kind === "chat" ? (
                <ChatConversation
                  key={selected.key}
                  messages={chats.messagesByThread[selected.id] ?? []}
                  isLoading={chats.isLoadingMessages}
                  isVisible={phonePane === "thread"}
                  canReply={canReply}
                  adminId={adminUser?.id}
                  draft={chatDrafts[selected.id] ?? ""}
                  onDraft={(text) => setChatDrafts((current) => ({ ...current, [selected.id]: text }))}
                  onSend={async () => {
                    if (await chats.send(selected.id, (chatDrafts[selected.id] ?? "").trim())) {
                      setChatDrafts((current) => ({ ...current, [selected.id]: "" }));
                    }
                  }}
                />
              ) : (
                <EmailConversation
                  key={selected.key}
                  detail={emailDetail}
                  error={emails.openError}
                  onRetry={() => void emails.open(selected.id)}
                  isVisible={phonePane === "thread"}
                  canReply={canReply}
                  canViewAccount={can("users.view")}
                  signedBy={adminUser?.fullName?.split(" ")[0] || "The team"}
                  draft={emailDrafts[selected.id] ?? EMPTY_DRAFT}
                  onDraft={(draft) =>
                    setEmailDrafts((current) => ({
                      ...current,
                      [selected.id]: draft.clientKey ? draft : { ...draft, clientKey: newDraft().clientKey },
                    }))
                  }
                  onSend={() => sendEmail(selected.id)}
                  onSendAgain={(messageId) => emails.sendAgain(selected.id, messageId)}
                  onOpenEmail={(threadId) => {
                    setSearch("");
                    setStatusFilter("all");
                    setChannel("all");
                    setMineOnly(false);
                    choose(itemKey("email", threadId), { isLinked: true });
                  }}
                />
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

const EMPTY_DRAFT: EmailDraft = { body: "", files: [], clientKey: "" };

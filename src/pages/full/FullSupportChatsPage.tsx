import { Check, RefreshCw, RotateCcw, ShieldAlert } from "lucide-react";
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
  longestWaitFirst,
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
    defaultStatus: "waiting_on_admin",
  });
  const filter = statusFilter as InboxFilter;
  const [channel, setChannel] = useState<InboxChannel>("all");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // Opened from another conversation. It may be too old to be in the list until it has loaded.
  const [linkedKey, setLinkedKey] = useState<string | null>(null);
  // Below `lg` the list and the open conversation take turns filling the card.
  const [phonePane, setPhonePane] = useState<"list" | "thread">("list");
  const threadPaneRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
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

  // Answering moves a conversation out of "To answer". The open one stays listed until
  // another is chosen, so the screen never swaps to somebody else mid-conversation.
  const inChannel = (item: { kind: string; assigneeId: string | null }) =>
    channel === "all" || (channel === "mine" ? item.assigneeId === adminUser?.id : item.kind === channel);
  const pool = all.filter(inChannel);
  const term = search.trim().toLowerCase();
  const listed = pool.filter(
    (item) => (term ? item.searchText.includes(term) : inFilter(item, filter) || item.key === selectedKey),
  );
  const order = !term && filter === "waiting_on_admin" ? longestWaitFirst : newestFirst;
  const listedKeys = new Set(listed.map((item) => item.key));
  const visible = term
    ? [...listed, ...foundByServer.filter((item) => !listedKeys.has(item.key) && inChannel(item))].sort(order)
    : [...listed].sort(order);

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

  const selected =
    visible.find((item) => item.key === selectedKey) ?? all.find((item) => item.key === selectedKey) ?? null;
  const position = visible.findIndex((item) => item.key === selectedKey);
  const stepTo = (step: 1 | -1) => {
    const item = position < 0 ? undefined : visible[position + step];
    return item ? () => choose(item.key) : undefined;
  };
  // Whoever has waited longest, apart from the one on screen.
  const nextWaiting = pool
    .filter((item) => item.key !== selectedKey && inFilter(item, "waiting_on_admin"))
    .sort(longestWaitFirst)[0];

  function choose(key: string, { isLinked = false } = {}) {
    setLinkedKey(isLinked ? key : null);
    setSelectedKey(key);
    setPhonePane("thread");
  }

  function clearSelectionFor(change: () => void) {
    setLinkedKey(null);
    setSelectedKey(null);
    change();
  }

  function toggleResolved() {
    if (!selected || !canManage || selected.setAside) return;
    const isOpen = selected.status !== "resolved";
    void (selected.kind === "chat" ? chats : emails).setStatus(selected.id, isOpen ? "resolved" : "waiting_on_admin");
    if (isOpen && filter === "waiting_on_admin" && nextWaiting) choose(nextWaiting.key);
  }

  const onShortcut = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
    if (target.closest("input, textarea, select, [contenteditable], [role=dialog]")) {
      if (event.key === "Escape") target.blur();
      return;
    }
    const actions: Record<string, (() => void) | undefined> = {
      j: stepTo(1),
      k: stepTo(-1),
      e: toggleResolved,
      r: () => threadPaneRef.current?.querySelector("textarea")?.focus(),
      s: () => searchRef.current?.querySelector("input")?.focus(),
    };
    const action = actions[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  };
  const onShortcutRef = useRef(onShortcut);
  onShortcutRef.current = onShortcut;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onShortcutRef.current(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  if (isLoading) return <LoadingState label="Loading the support inbox..." />;
  if (error) return <ErrorState description={error} onRetry={() => void load()} />;

  const open = all.filter((item) => item.setAside === null && item.status !== "resolved");
  const waiting = open.filter((item) => item.status === "waiting_on_admin");
  const longest = waiting
    .map((item) => item.waitingSince)
    .filter((since): since is string => Boolean(since))
    .sort()[0];
  const mailbox = emails.desk?.mailbox;
  const people = emails.desk?.people ?? [];
  const figures = [
    { label: "To answer", value: waiting.length },
    { label: "Longest wait", value: longest ? waitedFor(longest) : "None" },
    { label: "Open", value: open.length },
    {
      label: "Usual email reply",
      value: emails.desk?.typicalReplySeconds == null ? "None yet" : formatWait(emails.desk.typicalReplySeconds),
    },
  ];
  const emailDetail = selected?.kind === "email" ? emails.details[selected.id] : undefined;
  const selectedEmail = selected?.kind === "email" ? (emailDetail?.thread ?? emails.threads.find((t) => t.id === selected.id)) : undefined;
  const isResolved = selected?.status === "resolved";

  async function sendEmail(threadId: string) {
    const draft = emailDrafts[threadId];
    const shown = emails.details[threadId]?.thread;
    if (!draft || !shown) return false;
    const outcome = await emails.reply(threadId, {
      ...draft,
      body: draft.body.trim(),
      seenCount: shown.messageCount,
    });
    if (outcome === "failed") return false; // The same key goes again, so it can't be sent twice.
    setEmailDrafts((current) => ({
      ...current,
      [threadId]: outcome === "kept" ? newDraft() : { ...draft, clientKey: newDraft().clientKey },
    }));
    return outcome === "kept";
  }

  return (
    <div className="workspace flex min-h-0 flex-1 flex-col bg-surface">
      <header
        className={`flex min-h-11 shrink-0 items-center gap-x-5 border-b border-line px-3 sm:px-4 ${phonePane === "thread" ? "max-lg:hidden" : ""}`}
      >
        <h1 className="shrink-0 text-[15px] font-semibold text-ink">Support inbox</h1>
        <dl className="flex min-w-0 flex-1 items-center gap-x-5 overflow-hidden whitespace-nowrap text-[12.5px] text-textMuted">
          {figures.map(({ label, value }) => (
            <div key={label} className="flex gap-1.5 max-sm:[&:nth-child(n+2)]:hidden max-lg:[&:nth-child(n+4)]:hidden">
              <dt>{label}</dt>
              <dd className="font-medium tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-1 max-sm:hidden">
            <LiveIndicator {...CONNECTION[connectionState]} />
          </span>
          <Button variant="ghost" className="!h-8 !px-2.5 max-sm:!h-11" onClick={() => navigate("/support-chats")}>
            Team
          </Button>
          <Button
            variant="ghost"
            className="!size-8 !p-0 max-sm:!size-11"
            aria-label="Refresh"
            title="Refresh"
            onClick={() => void load()}
          >
            <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} aria-hidden />
          </Button>
        </div>
      </header>

      {mailbox?.problem ? (
        <InlineAlert tone="warning" className="m-2 shrink-0">
          {mailbox.problem} Nothing is lost: new emails are still in the support Gmail
          {mailbox.problemSince ? `, since ${formatDateTime(mailbox.problemSince)}` : ""}, and will appear here once it
          is fixed.
        </InlineAlert>
      ) : mailbox && !mailbox.connected ? (
        <InlineAlert className="m-2 shrink-0">
          Email isn't connected yet, so only chats appear here. Emails are in the support Gmail.
        </InlineAlert>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(290px,340px),minmax(0,1fr)]">
        <section
          aria-label="Conversations"
          className={`flex min-h-0 min-w-0 flex-col lg:border-r lg:border-line ${phonePane === "thread" ? "max-lg:hidden" : ""}`}
        >
          <InboxList
            items={visible}
            counts={counts}
            search={search}
            onSearch={(value) => {
              setLinkedKey(null);
              setSearch(value);
            }}
            searchRef={searchRef}
            filter={filter}
            onFilter={(value) => clearSelectionFor(() => setStatusFilter(value))}
            channel={channel}
            onChannel={setChannel}
            selectedKey={selectedKey}
            onSelect={(item) => choose(item.key)}
          />
          <p className="shrink-0 border-t border-lineSoft px-3 py-1.5 text-xs text-textMuted max-lg:hidden">
            Keys: J next, K back, R reply, E resolve, S search
          </p>
        </section>

        <section
          ref={threadPaneRef}
          aria-label="Conversation"
          className={`flex min-h-0 min-w-0 flex-col ${phonePane === "list" ? "max-lg:hidden" : ""}`}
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
                onPrevious={stepTo(-1)}
                onNext={stepTo(1)}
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
                    leftIcon={selected.setAside ? undefined : <ShieldAlert className="size-4" aria-hidden />}
                    title={selected.setAside ? undefined : "Spam"}
                    onClick={() => void emails.setSpam(selected.id, !selected.setAside)}
                  >
                    {selected.setAside ? "Move to inbox" : <span className="sr-only">Spam</span>}
                  </Button>
                ) : null}
                {canManage && !selected.setAside ? (
                  <Button
                    variant="secondary"
                    className="!h-8 max-sm:!h-11"
                    leftIcon={isResolved ? <RotateCcw className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
                    title={isResolved ? "Reopen (E)" : "Resolve (E)"}
                    onClick={toggleResolved}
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
                  customerName={selected.isVendor ? "" : selected.name}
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
                  onSend={async () => {
                    await sendEmail(selected.id);
                  }}
                  onSendAndNext={
                    nextWaiting &&
                    (async () => {
                      // Unless they opened another one while it was sending.
                      if (await sendEmail(selected.id))
                        setSelectedKey((current) => (current === selected.key ? nextWaiting.key : current));
                    })
                  }
                  onSendAgain={(messageId) => emails.sendAgain(selected.id, messageId)}
                  onOpenEmail={(threadId) => {
                    setSearch("");
                    setStatusFilter("all");
                    setChannel("all");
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

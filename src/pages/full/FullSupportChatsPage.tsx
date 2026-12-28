import {
  ArrowLeft,
  Check,
  Clock3,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Store,
  UserRound,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";

import {
  getSupportChatMessages,
  getSupportChatThreads,
  sendSupportChatMessage,
  updateSupportChatThreadStatus,
} from "@/api/chatApi";
import {
  mapSupportChatMessage,
  mapSupportChatThread,
} from "@/api/mappers";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LiveIndicator } from "@/components/ui/LiveIndicator";
import { LoadingState } from "@/components/ui/LoadingState";
import { SearchInput } from "@/components/ui/SearchInput";
import { MessageAttachment } from "@/components/support/MessageAttachment";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import {
  useAdminRealtime,
  type AdminRealtimeEventEnvelope,
} from "@/hooks/useAdminRealtime";
import { useQueueSearchParams } from "@/hooks/useQueueSearchParams";
import { useToast } from "@/hooks/useToast";
import type { SupportChatMessage, SupportChatStatus, SupportChatThread } from "@/types";
import { formatDateTime } from "@/utils/format";

type SupportThreadRealtimePayload = {
  id: string;
  customer_user_id: string;
  vendor_user_id: string;
  thread_type: "support";
  subject?: string | null;
  store: {
    id: string;
    title: string;
    image_key?: string | null;
    image_url?: string | null;
  };
  counterpart: {
    user_id: string;
    name: string;
    avatar_url?: string | null;
    role: "customer" | "vendor" | "admin";
  };
  support_status?: "waiting_on_admin" | "waiting_on_customer" | "resolved" | null;
  assigned_admin_user_id?: string | null;
  assigned_admin_name?: string | null;
  assigned_admin_at?: string | null;
  resolved_at?: string | null;
  last_message_text?: string | null;
  last_message_at?: string | null;
  unread_count: number;
  created_at: string;
  updated_at: string;
};

type SupportMessageRealtimePayload = {
  id: string;
  thread_id: string;
  sender_user_id: string;
  recipient_user_id: string;
  sender_role: "customer" | "vendor" | "admin";
  body: string;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
};

type SupportMessagesReadRealtimePayload = {
  thread_id: string;
  reader_user_id: string;
  message_ids: string[];
  read_at: string;
};

type StatusTone = "success" | "warning" | "info";

const roleCopy = {
  customer: "Customer",
  vendor: "Vendor",
  admin: "Admin",
} as const;

const statusFilters: Array<SupportChatStatus | "all"> = [
  "all",
  "waiting_on_admin",
  "waiting_on_customer",
  "resolved",
];

const statusFilterLabels: Record<SupportChatStatus | "all", string> = {
  all: "All",
  waiting_on_admin: "Waiting on admin",
  waiting_on_customer: "Waiting on user",
  resolved: "Resolved",
};

const statusRailClass: Record<StatusTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
};

const statusPillClass: Record<StatusTone, string> = {
  success: "text-ink",
  warning: "text-ink",
  info: "text-ink",
};

function sortThreads(threads: SupportChatThread[]) {
  return [...threads].sort((left, right) => {
    const leftTime = new Date(left.lastMessageAt ?? left.updatedAt).getTime();
    const rightTime = new Date(right.lastMessageAt ?? right.updatedAt).getTime();
    return rightTime - leftTime;
  });
}

function upsertThread(threads: SupportChatThread[], nextThread: SupportChatThread) {
  const existingIndex = threads.findIndex((thread) => thread.id === nextThread.id);
  if (existingIndex < 0) {
    return sortThreads([nextThread, ...threads]);
  }

  const next = [...threads];
  next[existingIndex] = {
    ...next[existingIndex],
    ...nextThread,
  };
  return sortThreads(next);
}

function upsertMessage(messages: SupportChatMessage[], nextMessage: SupportChatMessage) {
  const existingIndex = messages.findIndex((message) => message.id === nextMessage.id);
  if (existingIndex < 0) {
    return [...messages, nextMessage].sort(
      (left, right) => new Date(left.time).getTime() - new Date(right.time).getTime(),
    );
  }

  const next = [...messages];
  next[existingIndex] = nextMessage;
  return next.sort(
    (left, right) => new Date(left.time).getTime() - new Date(right.time).getTime(),
  );
}

function isSameChatDay(left: string, right: string) {
  const a = new Date(left);
  const b = new Date(right);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatMessageDayLabel(value: string) {
  const date = new Date(value);
  const now = new Date();
  if (isSameChatDay(value, now.toISOString())) {
    return "Today";
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameChatDay(value, yesterday.toISOString())) {
    return "Yesterday";
  }
  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatThreadTime(value?: string | null) {
  if (!value) {
    return "Just now";
  }

  const date = new Date(value);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function getSupportStatusMeta(
  status: SupportChatStatus | null | undefined,
  role: SupportChatThread["counterpart"]["role"],
): { label: string; tone: StatusTone } {
  if (status === "resolved") {
    return { label: "Resolved", tone: "success" };
  }

  if (status === "waiting_on_customer") {
    return { label: role === "vendor" ? "Waiting on vendor" : "Waiting on customer", tone: "info" };
  }

  return { label: "Waiting on admin", tone: "warning" };
}

function getConnectionMeta(state: "disconnected" | "connecting" | "connected") {
  if (state === "connected") {
    return { label: "Live", tone: "success" as const };
  }
  if (state === "connecting") {
    return { label: "Reconnecting", tone: "warning" as const };
  }
  return { label: "Offline", tone: "danger" as const };
}

export function FullSupportChatsPage() {
  const navigate = useNavigate();
  const { adminUser, token } = useAdminAuth();
  const { connectionState, subscribe } = useAdminRealtime();
  const { showToast } = useToast();
  const { can } = useAdminPermissions();
  const canReply = can("support.respond");
  const canManage = can("support.manage");
  const [threads, setThreads] = useState<SupportChatThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  // Below `lg` the inbox and the open thread take turns filling the card.
  const [phonePane, setPhonePane] = useState<"list" | "thread">("list");
  const threadPaneRef = useRef<HTMLElement>(null);
  const [messagesByThread, setMessagesByThread] = useState<Record<string, SupportChatMessage[]>>(
    {},
  );
  const [isLoadingThreads, setIsLoadingThreads] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    query: search,
    setQuery: setSearch,
    statusFilter,
    setStatusFilter,
  } = useQueueSearchParams({
    statusValues: ["waiting_on_admin", "waiting_on_customer", "resolved"],
  });
  const [composer, setComposer] = useState("");
  // Answering a chat moves it out of "Waiting on admin". It stays listed until the
  // filter changes, so the screen never swaps to another customer mid-conversation.
  const [answered, setAnswered] = useState<{ threadId: string; filter: string } | null>(null);
  const messageScrollerRef = useRef<HTMLDivElement | null>(null);
  const selectedThreadIdRef = useRef<string | null>(null);
  const threadsRef = useRef<SupportChatThread[]>([]);

  useEffect(() => {
    selectedThreadIdRef.current = selectedThreadId;
  }, [selectedThreadId]);

  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  const scrollMessagesToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const node = messageScrollerRef.current;
    if (!node) {
      return;
    }

    node.scrollTo({
      top: node.scrollHeight,
      behavior,
    });
  }, []);

  const loadThreads = useCallback(async (quietly = false) => {
    if (!token) {
      return;
    }

    if (!quietly) setIsLoadingThreads(true);
    setError(null);
    try {
      const result = await getSupportChatThreads(token);
      const sorted = sortThreads(result);
      setThreads(sorted);
      setSelectedThreadId((current) => current ?? sorted[0]?.id ?? null);
    } catch (loadError) {
      if (quietly) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load support chats.");
    } finally {
      setIsLoadingThreads(false);
    }
  }, [token]);

  const loadMessages = useCallback(
    async (threadId: string) => {
      if (!token) {
        return;
      }

      setIsLoadingMessages(true);
      try {
        const result = await getSupportChatMessages(token, threadId);
        setMessagesByThread((current) => ({ ...current, [threadId]: result }));
        setThreads((current) =>
          current.map((thread) =>
            thread.id === threadId && canReply ? { ...thread, unreadCount: 0 } : thread,
          ),
        );
      } catch (loadError) {
        showToast({
          title: "Unable to load messages",
          description:
            loadError instanceof Error ? loadError.message : "Please try again shortly.",
          tone: "error",
        });
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [canReply, showToast, token],
  );

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  // Whatever was said while the connection was down was never announced here.
  const wasConnectedRef = useRef(true);
  useEffect(() => {
    if (connectionState !== "connected") {
      wasConnectedRef.current = false;
      return;
    }
    if (wasConnectedRef.current) return;
    wasConnectedRef.current = true;
    void loadThreads(true);
    if (selectedThreadIdRef.current) void loadMessages(selectedThreadIdRef.current);
  }, [connectionState, loadMessages, loadThreads]);

  useEffect(() => {
    if (!selectedThreadId) {
      return;
    }

    if (messagesByThread[selectedThreadId]) {
      return;
    }

    void loadMessages(selectedThreadId);
  }, [loadMessages, messagesByThread, selectedThreadId]);

  useEffect(() => {
    const unsubscribeThread = subscribe(
      "chat.thread.updated",
      (event: AdminRealtimeEventEnvelope) => {
        const payload = event.payload as SupportThreadRealtimePayload | undefined;
        if (!payload?.id || payload.thread_type !== "support") {
          return;
        }

        const nextThread = mapSupportChatThread(payload);
        setThreads((current) => upsertThread(current, nextThread));
        setSelectedThreadId((current) => current ?? nextThread.id);
      },
    );

    const unsubscribeMessage = subscribe(
      "chat.message.created",
      (event: AdminRealtimeEventEnvelope) => {
        const payload = event.payload as SupportMessageRealtimePayload | undefined;
        if (!payload?.id || !payload.thread_id) {
          return;
        }

        const knownThreadIds = new Set(threadsRef.current.map((thread) => thread.id));
        if (!knownThreadIds.has(payload.thread_id) && selectedThreadIdRef.current !== payload.thread_id) {
          return;
        }

        const nextMessage = mapSupportChatMessage(payload);
        setMessagesByThread((current) => ({
          ...current,
          [nextMessage.threadId]: upsertMessage(current[nextMessage.threadId] ?? [], nextMessage),
        }));

        if (
          selectedThreadIdRef.current === nextMessage.threadId &&
          nextMessage.senderUserId !== adminUser?.id
        ) {
          void loadMessages(nextMessage.threadId);
        } else if (selectedThreadIdRef.current === nextMessage.threadId) {
          window.requestAnimationFrame(() => {
            scrollMessagesToBottom();
          });
        }
      },
    );

    const unsubscribeRead = subscribe(
      "chat.messages.read",
      (event: AdminRealtimeEventEnvelope) => {
        const payload = event.payload as SupportMessagesReadRealtimePayload | undefined;
        if (!payload?.thread_id || !payload.message_ids?.length) {
          return;
        }

        const readIds = new Set(payload.message_ids);
        setMessagesByThread((current) => {
          const existing = current[payload.thread_id];
          if (!existing?.length) {
            return current;
          }

          return {
            ...current,
            [payload.thread_id]: existing.map((message) =>
              readIds.has(message.id)
                ? {
                    ...message,
                    isRead: true,
                    readAt: payload.read_at,
                  }
                : message,
            ),
          };
        });
      },
    );

    return () => {
      unsubscribeThread();
      unsubscribeMessage();
      unsubscribeRead();
    };
  }, [adminUser?.id, loadMessages, scrollMessagesToBottom, subscribe]);

  const filteredThreads = useMemo(() => {
    const term = search.trim().toLowerCase();
    return threads.filter((thread) => {
      const isJustAnswered = answered?.threadId === thread.id && answered.filter === statusFilter;
      if (
        statusFilter !== "all" &&
        !isJustAnswered &&
        (thread.supportStatus ?? "waiting_on_admin") !== statusFilter
      ) {
        return false;
      }

      if (!term) {
        return true;
      }

      const haystack = [
        thread.counterpart.name,
        thread.subject ?? "",
        thread.lastMessageText ?? "",
        roleCopy[thread.counterpart.role],
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [answered, search, statusFilter, threads]);

  const threadCounts = useMemo(() => {
    return {
      all: threads.length,
      waiting_on_admin: threads.filter(
        (thread) => (thread.supportStatus ?? "waiting_on_admin") === "waiting_on_admin",
      ).length,
      waiting_on_customer: threads.filter(
        (thread) => (thread.supportStatus ?? "waiting_on_admin") === "waiting_on_customer",
      ).length,
      resolved: threads.filter(
        (thread) => (thread.supportStatus ?? "waiting_on_admin") === "resolved",
      ).length,
    } satisfies Record<SupportChatStatus | "all", number>;
  }, [threads]);

  const unreadTotal = useMemo(
    () => threads.reduce((sum, thread) => sum + thread.unreadCount, 0),
    [threads],
  );

  useEffect(() => {
    if (!filteredThreads.length) {
      setSelectedThreadId(null);
      return;
    }

    if (!selectedThreadId || !filteredThreads.some((thread) => thread.id === selectedThreadId)) {
      setSelectedThreadId(filteredThreads[0].id);
    }
  }, [filteredThreads, selectedThreadId]);

  const selectedThread =
    filteredThreads.find((thread) => thread.id === selectedThreadId) ??
    threads.find((thread) => thread.id === selectedThreadId) ??
    null;
  const selectedMessages = selectedThreadId ? messagesByThread[selectedThreadId] ?? [] : [];
  const newestMessageId = selectedMessages.at(-1)?.id;

  // On opening a chat, once its messages are in, and whenever one is added. On a
  // phone the conversation is hidden behind the list until it is tapped, and a
  // hidden pane can't scroll, so showing it counts as opening it.
  useEffect(() => {
    if (!newestMessageId) return;
    window.requestAnimationFrame(() => scrollMessagesToBottom("auto"));
  }, [newestMessageId, phonePane, scrollMessagesToBottom, selectedThreadId]);

  const connectionMeta = getConnectionMeta(connectionState);
  const selectedStatusMeta = selectedThread
    ? getSupportStatusMeta(selectedThread.supportStatus, selectedThread.counterpart.role)
    : null;

  async function handleSend() {
    if (!token || !selectedThreadId || !composer.trim()) {
      return;
    }

    setIsSending(true);
    setAnswered({ threadId: selectedThreadId, filter: statusFilter });
    try {
      const nextMessage = await sendSupportChatMessage(token, selectedThreadId, composer.trim());
      setComposer("");
      setMessagesByThread((current) => ({
        ...current,
        [selectedThreadId]: upsertMessage(current[selectedThreadId] ?? [], nextMessage),
      }));
      setThreads((current) =>
        current.map((thread) =>
          thread.id === selectedThreadId
            ? {
                ...thread,
                lastMessageText: nextMessage.text,
                lastMessageAt: nextMessage.time,
                supportStatus: "waiting_on_customer" as const,
                unreadCount: 0,
              }
            : thread,
        ),
      );

      window.requestAnimationFrame(() => {
        scrollMessagesToBottom();
      });
    } catch (sendError) {
      showToast({
        title: "Unable to send reply",
        description: sendError instanceof Error ? sendError.message : "Please try again shortly.",
        tone: "error",
      });
    } finally {
      setIsSending(false);
    }
  }

  async function handleStatusChange(status: SupportChatStatus) {
    if (!token || !selectedThreadId) {
      return;
    }

    try {
      const nextThread = await updateSupportChatThreadStatus(token, selectedThreadId, status);
      setThreads((current) => upsertThread(current, nextThread));
      showToast({
        title: status === "resolved" ? "Thread resolved" : "Thread reopened",
        description:
          status === "resolved"
            ? "The support thread is now marked as resolved."
            : "The support thread is active again.",
        tone: "success",
      });
    } catch (statusError) {
      showToast({
        title: "Unable to update thread",
        description:
          statusError instanceof Error ? statusError.message : "Please try again shortly.",
        tone: "error",
      });
    }
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    void handleSend();
  }

  if (isLoadingThreads) {
    return <LoadingState label="Loading support conversations..." />;
  }

  if (error) {
    return <ErrorState description={error} onRetry={() => void loadThreads()} />;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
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
            Support chats
          </h1>
          <p className="mt-1 max-w-[70ch] text-sm text-textMuted">
            Every shopper and vendor conversation ODOS support is handling, live.
          </p>
        </div>
        <div className="admin-header-actions">
          <div className="px-1">
            <LiveIndicator
              label={connectionMeta.label}
              tone={connectionMeta.tone}
              pulse={connectionState !== "disconnected"}
            />
          </div>
          <Button variant="ghost" className="max-sm:hidden" leftIcon={<ArrowLeft className="size-4" />} onClick={() => navigate("/support-chats")}>
            Brief overview
          </Button>
          <Button
            variant="secondary"
            leftIcon={<RefreshCw className={`size-4 ${isLoadingThreads ? "animate-spin" : ""}`} />}
            onClick={() => void loadThreads()}
          >
            Refresh
          </Button>
        </div>
      </div>

      <div className="kpi-strip">
        {[
          { label: "Open threads", value: threadCounts.all - threadCounts.resolved },
          { label: "Waiting on admin", value: threadCounts.waiting_on_admin },
          { label: "Waiting on user", value: threadCounts.waiting_on_customer },
          { label: "Unread", value: unreadTotal },
        ].map((stat) => (
          <div key={stat.label} className="min-w-0 bg-surface px-4 py-3.5">
            <p className="text-[13px] font-medium text-textMuted">{stat.label}</p>
            <p className="figure mt-1.5 text-[26px] font-semibold leading-[30px] text-ink">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Console: thread rail + conversation */}
      <div className="grid grid-cols-1 overflow-hidden rounded-card border border-line bg-surface lg:grid-cols-[360px,minmax(0,1fr)]">
        <section
          aria-label="Conversations"
          className={`flex min-h-[420px] min-w-0 flex-col lg:min-h-[640px] lg:border-r lg:border-line ${phonePane === "thread" ? "max-lg:hidden" : ""}`}
        >
          <div className="px-4 pt-3">
            <SearchInput
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by person, topic, or message"
            />
            <div className="mt-2 flex flex-wrap gap-x-4" role="tablist" aria-label="Filter threads">
              {statusFilters.map((filter) => {
                const isActive = statusFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStatusFilter(filter)}
                    className={`inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[13px] font-medium transition-colors ${
                      isActive
                        ? "border-ink text-ink"
                        : "border-transparent text-textMuted hover:text-ink"
                    }`}
                  >
                    {statusFilterLabels[filter]}
                    <span className="text-[12.5px] font-normal tabular-nums">{threadCounts[filter]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto border-t border-lineSoft">
            {filteredThreads.length === 0 ? (
              <EmptyState
                title={threads.length === 0 ? "No support chats yet" : "Nothing matches"}
                description={
                  threads.length === 0
                    ? "When a shopper or vendor writes to ODOS support, the conversation appears here for everyone on the support team."
                    : "Try another filter or search."
                }
              />
            ) : (
              <div className="divide-y divide-lineSoft">
                {filteredThreads.map((thread) => {
                  const isSelected = thread.id === selectedThreadId;
                  const isVendor = thread.counterpart.role === "vendor";
                  const statusMeta = getSupportStatusMeta(
                    thread.supportStatus,
                    thread.counterpart.role,
                  );

                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => {
                        setSelectedThreadId(thread.id);
                        void loadMessages(thread.id);
                        setPhonePane("thread");
                        if (window.matchMedia("(max-width: 1023px)").matches) {
                          requestAnimationFrame(() => threadPaneRef.current?.scrollIntoView({ block: "start" }));
                        }
                      }}
                      className={`relative block w-full pl-4 text-left transition-colors ${
                        isSelected ? "bg-navSelected" : "hover:bg-surfaceMuted"
                      }`}
                    >
                      <span className={`absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full ${statusRailClass[statusMeta.tone]}`} />
                      <div className="flex items-start gap-3 py-2.5 pr-4">
                        <div
                          className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-navSelected text-ink2"
                          title={isVendor ? "Vendor" : "Customer"}
                        >
                          {isVendor ? <Store className="size-[14px]" /> : <UserRound className="size-[14px]" />}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className={`truncate text-[13.5px] text-ink ${thread.unreadCount > 0 ? "font-semibold" : "font-medium"}`}>
                              {thread.counterpart.name}
                            </p>
                            <span className="shrink-0 text-xs text-textMuted">
                              {formatThreadTime(thread.lastMessageAt ?? thread.updatedAt)}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[12.5px] text-textMuted">
                            {roleCopy[thread.counterpart.role]}, {thread.store.title}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p className="truncate text-[12.5px] text-textMuted">
                              {thread.lastMessageText || thread.subject || "No messages yet"}
                            </p>
                            {thread.unreadCount > 0 ? (
                              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium tabular-nums text-ink">
                                <span className="size-1.5 rounded-full bg-accent" aria-hidden />
                                {thread.unreadCount}
                                <span className="sr-only"> unread</span>
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Phones: the thread fills the screen under the top bar so the
            composer stays at the bottom and the messages scroll on their own. */}
        <section
          ref={threadPaneRef}
          aria-label="Conversation"
          className={`flex min-w-0 scroll-mt-[calc(var(--topbar-h)+0.5rem)] flex-col max-lg:h-[calc(100dvh-var(--topbar-h)-1rem)] lg:min-h-[640px] ${phonePane === "list" ? "max-lg:hidden" : ""}`}
        >
          {!selectedThread ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                title="Choose a conversation"
                description="Pick a thread on the left to read and reply."
              />
            </div>
          ) : (
            <>
              <div className="border-b border-lineSoft px-4 py-3 sm:px-5 sm:py-4">
                <button
                  type="button"
                  onClick={() => setPhonePane("list")}
                  className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-sm font-medium text-ink2 hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 lg:hidden"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  All conversations
                </button>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <p className="text-[12.5px] text-textMuted">
                      {roleCopy[selectedThread.counterpart.role]}, {selectedThread.store.title}
                    </p>
                    <h2 className="mt-0.5 truncate font-display text-xl font-semibold text-ink">
                      {selectedThread.counterpart.name}
                    </h2>
                    <p className="mt-1 truncate text-sm text-textMuted">
                      {selectedThread.subject || "General support conversation"}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {selectedStatusMeta ? (
                      <span className={`inline-flex items-center gap-2 text-[13px] ${statusPillClass[selectedStatusMeta.tone]}`}>
                        <span className={`size-[7px] rounded-full ${statusRailClass[selectedStatusMeta.tone]}`} aria-hidden />
                        {selectedStatusMeta.label}
                      </span>
                    ) : null}
                    <Button
                      variant="secondary"
                      onClick={() => navigate(`/support-chats/full/${selectedThread.id}`)}
                    >
                      Open dossier
                    </Button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-textMuted max-sm:text-[13px]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 className="size-[13px]" />
                    {formatDateTime(selectedThread.lastMessageAt ?? selectedThread.updatedAt)}
                  </span>
                  {selectedThread.assignedAdminName ? (
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="size-[13px]" />
                      {selectedThread.assignedAdminName}
                    </span>
                  ) : null}
                  {!canManage ? null : selectedThread.supportStatus === "resolved" ? (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange("waiting_on_admin")}
                      className="inline-flex items-center gap-1.5 font-medium text-accent underline-offset-4 hover:text-accentHover hover:underline"
                    >
                      <RotateCcw className="size-[13px]" />
                      Reopen thread
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange("resolved")}
                      className="inline-flex items-center gap-1.5 font-medium text-accent underline-offset-4 hover:text-accentHover hover:underline"
                    >
                      <Check className="size-[13px]" />
                      Mark resolved
                    </button>
                  )}
                </div>
              </div>

              <div
                ref={messageScrollerRef}
                role="log"
                aria-label="Messages"
                aria-live="polite"
                className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain bg-surfaceMuted px-3 py-4 sm:px-4"
              >
                {isLoadingMessages && selectedMessages.length === 0 ? (
                  <LoadingState label="Loading messages..." />
                ) : selectedMessages.length === 0 ? (
                  <EmptyState
                    title="No messages yet"
                    description="This support thread is open and ready for the first reply."
                  />
                ) : (
                  selectedMessages.map((message, index) => {
                    const isAdmin = message.senderRole === "admin" || message.senderUserId === adminUser?.id;
                    const previous = selectedMessages[index - 1];
                    const showDay =
                      !previous || !isSameChatDay(previous.time, message.time);

                    return (
                      <div key={message.id}>
                        {showDay ? (
                          <div className="flex items-center gap-3 py-2">
                            <div className="h-px flex-1 bg-line" />
                            <span className="text-xs text-textMuted">
                              {formatMessageDayLabel(message.time)}
                            </span>
                            <div className="h-px flex-1 bg-line" />
                          </div>
                        ) : null}
                        <div className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[85%] rounded-card px-3.5 py-2.5 [overflow-wrap:anywhere] sm:max-w-[72%] ${
                              isAdmin
                                ? "rounded-br-md bg-navSelected text-ink"
                                : "rounded-bl-md border border-line bg-surface text-ink"
                            }`}
                          >
                            <MessageAttachment message={message} />
                            {message.text ? (
                              <p className={`whitespace-pre-wrap text-[13.5px] leading-5 ${message.attachmentUrl ? "mt-2" : ""}`}>
                                {message.text}
                              </p>
                            ) : null}
                            <p className="mt-1 text-xs text-textMuted">
                              {formatDateTime(message.time)}
                              {isAdmin && message.isRead ? ", Seen" : ""}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="border-t border-lineSoft bg-surface px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
                {canReply ? (
                  <>
                    <div className="flex items-end gap-2 rounded-card border border-lineStrong bg-surface p-1.5 pl-3 transition-colors focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15">
                      <textarea
                        value={composer}
                        onChange={(event) => setComposer(event.target.value)}
                        onKeyDown={handleComposerKeyDown}
                        placeholder="Write a reply…"
                        aria-label="Reply"
                        rows={1}
                        className="min-h-[40px] max-h-32 flex-1 resize-none bg-transparent py-2 text-[13.5px] leading-5 text-ink outline-none placeholder:text-textSubtle"
                      />
                      <Button
                        className="shrink-0"
                        onClick={() => void handleSend()}
                        isLoading={isSending}
                        disabled={!composer.trim()}
                        leftIcon={<Send className="size-4" />}
                      >
                        Send
                      </Button>
                    </div>
                    <p className="mt-1.5 px-1 text-xs text-textMuted max-lg:hidden">
                      Enter to send, Shift+Enter for a new line
                    </p>
                  </>
                ) : (
                  <p className="py-2 text-sm text-textMuted">Your role can read support chats but not answer them.</p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

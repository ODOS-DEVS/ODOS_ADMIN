import { useCallback, useEffect, useRef, useState } from "react";

import {
  getSupportChatMessages,
  getSupportChatThreads,
  sendSupportChatMessage,
  updateSupportChatThreadStatus,
} from "@/api/chatApi";
import { mapSupportChatMessage, mapSupportChatThread } from "@/api/mappers";
import { assignSupportChat } from "@/api/supportEmailApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminRealtime } from "@/hooks/useAdminRealtime";
import { useToast } from "@/hooks/useToast";
import type { SupportChatMessage, SupportChatStatus, SupportChatThread } from "@/types";

type ThreadPayload = Parameters<typeof mapSupportChatThread>[0];
type MessagePayload = Parameters<typeof mapSupportChatMessage>[0];
type ReadPayload = { thread_id: string; message_ids: string[]; read_at: string };

function upsertThread(threads: SupportChatThread[], next: SupportChatThread) {
  return threads.some((thread) => thread.id === next.id)
    ? threads.map((thread) => (thread.id === next.id ? { ...thread, ...next } : thread))
    : [next, ...threads];
}

function upsertMessage(messages: SupportChatMessage[], next: SupportChatMessage) {
  return [...messages.filter((message) => message.id !== next.id), next].sort(
    (left, right) => new Date(left.time).getTime() - new Date(right.time).getTime(),
  );
}

/** Support chats from the app, kept live. `openId` is the chat on screen. */
export function useSupportChats(openId: string | null, canReply: boolean) {
  const { adminUser, token } = useAdminAuth();
  const { connectionState, subscribe } = useAdminRealtime();
  const { showToast } = useToast();
  const [threads, setThreads] = useState<SupportChatThread[]>([]);
  const [messagesByThread, setMessagesByThread] = useState<Record<string, SupportChatMessage[]>>({});
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const openIdRef = useRef(openId);
  openIdRef.current = openId;
  const threadsRef = useRef(threads);
  threadsRef.current = threads;

  const fail = useCallback(
    (title: string, error: unknown) =>
      showToast({
        title,
        description: error instanceof Error ? error.message : "Please try again shortly.",
        tone: "error",
      }),
    [showToast],
  );

  const load = useCallback(async () => {
    if (token) setThreads(await getSupportChatThreads(token));
  }, [token]);

  const loadMessages = useCallback(
    async (threadId: string) => {
      if (!token) return;
      setIsLoadingMessages(true);
      try {
        const messages = await getSupportChatMessages(token, threadId);
        setMessagesByThread((current) => ({ ...current, [threadId]: messages }));
        if (canReply) {
          setThreads((current) =>
            current.map((thread) => (thread.id === threadId ? { ...thread, unreadCount: 0 } : thread)),
          );
        }
      } catch (error) {
        fail("Unable to load messages", error);
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [canReply, fail, token],
  );

  useEffect(() => {
    if (openId) void loadMessages(openId);
  }, [loadMessages, openId]);

  // Whatever was said while the connection was down was never announced here.
  const wasConnectedRef = useRef(true);
  useEffect(() => {
    if (connectionState !== "connected") {
      wasConnectedRef.current = false;
      return;
    }
    if (wasConnectedRef.current) return;
    wasConnectedRef.current = true;
    void load().catch(() => undefined);
    if (openIdRef.current) void loadMessages(openIdRef.current);
  }, [connectionState, load, loadMessages]);

  useEffect(() => {
    const stops = [
      subscribe("chat.thread.updated", (event) => {
        const payload = event.payload as ThreadPayload | undefined;
        if (!payload?.id || payload.thread_type !== "support") return;
        setThreads((current) => upsertThread(current, mapSupportChatThread(payload)));
      }),
      subscribe("chat.message.created", (event) => {
        const payload = event.payload as MessagePayload | undefined;
        if (!payload?.id || !threadsRef.current.some((thread) => thread.id === payload.thread_id)) return;
        const message = mapSupportChatMessage(payload);
        setMessagesByThread((current) => ({
          ...current,
          [message.threadId]: upsertMessage(current[message.threadId] ?? [], message),
        }));
        if (openIdRef.current === message.threadId && message.senderUserId !== adminUser?.id) {
          void loadMessages(message.threadId);
        }
      }),
      subscribe("chat.messages.read", (event) => {
        const payload = event.payload as ReadPayload | undefined;
        if (!payload?.thread_id || !payload.message_ids?.length) return;
        const readIds = new Set(payload.message_ids);
        setMessagesByThread((current) =>
          current[payload.thread_id]
            ? {
                ...current,
                [payload.thread_id]: current[payload.thread_id].map((message) =>
                  readIds.has(message.id) ? { ...message, isRead: true, readAt: payload.read_at } : message,
                ),
              }
            : current,
        );
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [adminUser?.id, loadMessages, subscribe]);

  /** True when it was sent. */
  async function send(threadId: string, text: string) {
    if (!token) return false;
    try {
      const message = await sendSupportChatMessage(token, threadId, text);
      setMessagesByThread((current) => ({
        ...current,
        [threadId]: upsertMessage(current[threadId] ?? [], message),
      }));
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                lastMessageText: message.text,
                lastMessageAt: message.time,
                supportStatus: "waiting_on_customer" as const,
                unreadCount: 0,
              }
            : thread,
        ),
      );
      return true;
    } catch (error) {
      fail("Unable to send reply", error);
      return false;
    }
  }

  async function setStatus(threadId: string, status: SupportChatStatus) {
    if (!token) return;
    try {
      const thread = await updateSupportChatThreadStatus(token, threadId, status);
      setThreads((current) => upsertThread(current, thread));
      showToast({ title: status === "resolved" ? "Marked resolved" : "Reopened", tone: "success" });
    } catch (error) {
      fail("Unable to update the conversation", error);
    }
  }

  async function assign(threadId: string, adminId: string) {
    if (!token) return;
    try {
      const thread = await assignSupportChat(token, threadId, adminId);
      setThreads((current) => upsertThread(current, thread));
      showToast({ title: `Now with ${thread.assignedAdminName ?? "them"}`, tone: "success" });
    } catch (error) {
      fail("Unable to pass it on", error);
    }
  }

  return { threads, messagesByThread, isLoadingMessages, load, send, setStatus, assign };
}

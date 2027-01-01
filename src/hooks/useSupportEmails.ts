import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/api/client";
import {
  assignSupportEmail,
  getSupportDesk,
  getSupportEmail,
  getSupportEmails,
  mapSupportEmailThread,
  replyToSupportEmail,
  sendSupportReplyAgain,
  setSupportEmailSpam,
  setSupportEmailStatus,
  type SupportDesk,
  type SupportEmailDetail,
  type SupportEmailEvent,
  type SupportEmailReply,
  type SupportEmailThread,
} from "@/api/supportEmailApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminRealtime } from "@/hooks/useAdminRealtime";
import { useToast } from "@/hooks/useToast";

/** New email is announced live. This catches anything announced while the connection was down. */
const REFRESH_MS = 60_000;

function upsert(threads: SupportEmailThread[], next: SupportEmailThread) {
  return [next, ...threads.filter((thread) => thread.id !== next.id)];
}

/** Email to support, kept live. `openId` is the email on screen, `search` looks inside every email. */
export function useSupportEmails(openId: string | null, search: string) {
  const { token } = useAdminAuth();
  const { subscribe } = useAdminRealtime();
  const { showToast } = useToast();
  const [threads, setThreads] = useState<SupportEmailThread[]>([]);
  const [found, setFound] = useState<SupportEmailThread[]>([]);
  const [details, setDetails] = useState<Record<string, SupportEmailDetail>>({});
  const [openError, setOpenError] = useState<string | null>(null);
  const [desk, setDesk] = useState<SupportDesk | null>(null);
  const openIdRef = useRef(openId);
  openIdRef.current = openId;

  const keep = useCallback((detail: SupportEmailDetail) => {
    setDetails((current) => ({ ...current, [detail.thread.id]: detail }));
    setThreads((current) => upsert(current, detail.thread));
  }, []);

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
    if (!token) return;
    const [nextThreads, nextDesk] = await Promise.all([getSupportEmails(token), getSupportDesk(token)]);
    setThreads(nextThreads);
    setDesk(nextDesk);
  }, [token]);

  const open = useCallback(
    async (threadId: string) => {
      if (!token) return;
      try {
        keep(await getSupportEmail(token, threadId));
        if (openIdRef.current === threadId) setOpenError(null);
      } catch (error) {
        if (openIdRef.current === threadId) {
          setOpenError(error instanceof Error ? error.message : "Unable to open this email.");
        }
      }
    },
    [keep, token],
  );

  useEffect(() => {
    setOpenError(null);
    if (openId) void open(openId);
  }, [open, openId]);

  useEffect(
    () =>
      subscribe("support.email.updated", (event) => {
        const payload = event.payload as SupportEmailEvent | undefined;
        if (!payload?.id) return;
        setThreads((current) => upsert(current, mapSupportEmailThread(payload)));
      }),
    [subscribe],
  );

  // Something newer than what is on screen: the customer wrote again, or a colleague answered.
  const listedAt = threads.find((thread) => thread.id === openId)?.lastMessageAt;
  const shownAt = openId ? details[openId]?.thread.lastMessageAt : undefined;
  useEffect(() => {
    if (openId && shownAt && listedAt && listedAt !== shownAt) void open(openId);
  }, [listedAt, open, openId, shownAt]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load().catch(() => undefined);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const term = search.trim();
  useEffect(() => {
    if (!token || term.length < 3) {
      setFound([]);
      return;
    }
    let isStale = false;
    const timer = window.setTimeout(() => {
      void getSupportEmails(token, term)
        .then((result) => !isStale && setFound(result))
        .catch(() => undefined);
    }, 300);
    return () => {
      isStale = true;
      window.clearTimeout(timer);
    };
  }, [term, token]);

  async function change(action: (token: string) => Promise<SupportEmailDetail>, failed: string, done?: string) {
    if (!token) return;
    try {
      keep(await action(token));
      if (done) showToast({ title: done, tone: "success" });
    } catch (error) {
      fail(failed, error);
    }
  }

  return {
    threads,
    found,
    details,
    openError,
    desk,
    load,
    open,
    /** True when the server has the reply. Whether it reached the customer shows on the message. */
    async reply(threadId: string, reply: SupportEmailReply) {
      if (!token) return false;
      try {
        keep(await replyToSupportEmail(token, threadId, reply));
        return true;
      } catch (error) {
        fail("Reply not sent", error);
        // Somebody else answered, or the customer wrote again: show it before they retry.
        if (error instanceof ApiError && error.status === 409) void open(threadId);
        return false;
      }
    },
    sendAgain: (threadId: string, messageId: string) =>
      change((t) => sendSupportReplyAgain(t, threadId, messageId), "Reply not sent"),
    setStatus: (threadId: string, status: "waiting_on_admin" | "resolved") =>
      change(
        (t) => setSupportEmailStatus(t, threadId, status),
        "Unable to update the conversation",
        status === "resolved" ? "Marked resolved" : "Reopened",
      ),
    setSpam: (threadId: string, spam: boolean) =>
      change(
        (t) => setSupportEmailSpam(t, threadId, spam),
        "Unable to move the email",
        spam ? "Moved to Set aside" : "Moved back to the inbox",
      ),
    assign: (threadId: string, adminId: string, name: string) =>
      change((t) => assignSupportEmail(t, threadId, adminId), "Unable to pass it on", `Now with ${name}`),
  };
}

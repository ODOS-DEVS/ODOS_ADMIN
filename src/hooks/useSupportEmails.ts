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

const isOutOfDate = (error: unknown) => error instanceof ApiError && error.status === 409;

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
    // An old conversation opened from a link isn't in the list, and must not close while it is read.
    setThreads((current) => [
      ...nextThreads,
      ...current.filter(({ id }) => id === openIdRef.current && !nextThreads.some((thread) => thread.id === id)),
    ]);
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
  // The count notices an email that was written earlier but only read from Gmail now.
  const listed = threads.find((thread) => thread.id === openId);
  const shown = openId ? details[openId]?.thread : undefined;
  const isBehind =
    Boolean(listed && shown) &&
    (listed?.messageCount !== shown?.messageCount || listed?.lastMessageAt !== shown?.lastMessageAt);
  useEffect(() => {
    if (openId && isBehind) void open(openId);
  }, [isBehind, open, openId]);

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

  async function change(
    threadId: string,
    action: (token: string) => Promise<SupportEmailDetail>,
    failed: string,
    done?: string,
  ) {
    if (!token) return;
    try {
      keep(await action(token));
      if (done) showToast({ title: done, tone: "success" });
    } catch (error) {
      fail(failed, error);
      if (isOutOfDate(error)) void open(threadId);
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
    /**
     * "kept": the server has the reply, and the message says whether it reached the customer.
     * "changed": refused, because the conversation is not what was on screen. Now it is.
     */
    async reply(threadId: string, reply: SupportEmailReply): Promise<"kept" | "changed" | "failed"> {
      if (!token) return "failed";
      try {
        keep(await replyToSupportEmail(token, threadId, reply));
        return "kept";
      } catch (error) {
        fail("Reply not sent", error);
        if (!isOutOfDate(error)) return "failed";
        await open(threadId);
        return "changed";
      }
    },
    sendAgain: (threadId: string, messageId: string) =>
      change(
        threadId,
        (t) => sendSupportReplyAgain(t, threadId, messageId, details[threadId]?.thread.messageCount ?? 0),
        "Reply not sent",
      ),
    setStatus: (threadId: string, status: "waiting_on_admin" | "resolved") =>
      change(
        threadId,
        (t) => setSupportEmailStatus(t, threadId, status),
        "Unable to update the conversation",
        status === "resolved" ? "Marked resolved" : "Reopened",
      ),
    setSpam: (threadId: string, spam: boolean) =>
      change(
        threadId,
        (t) => setSupportEmailSpam(t, threadId, spam),
        "Unable to move the email",
        spam ? "Moved to Set aside" : "Moved back to the inbox",
      ),
    assign: (threadId: string, adminId: string, name: string) =>
      change(threadId, (t) => assignSupportEmail(t, threadId, adminId), "Unable to pass it on", `Now with ${name}`),
  };
}

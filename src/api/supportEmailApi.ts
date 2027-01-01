import { API_BASE_URL, requestJson } from "@/api/client";
import { mapSupportChatThread } from "@/api/mappers";
import type { SupportChatStatus } from "@/types";

const BASE = "/admin/support-emails";

type BackendThread = {
  id: string;
  subject: string;
  customer_email: string;
  customer_name?: string | null;
  customer_user_id?: string | null;
  status: SupportChatStatus;
  set_aside?: "spam" | "automatic" | null;
  assigned_admin_user_id?: string | null;
  assigned_admin_name?: string | null;
  waiting_since?: string | null;
  resolved_at?: string | null;
  unread_count: number;
  message_count: number;
  last_message_text: string;
  last_message_at: string;
  created_at: string;
};

type BackendAttachment = { id: string; filename: string; content_type: string; size: number; available: boolean };

type BackendMessage = {
  id: string;
  direction: "in" | "out";
  from_name?: string | null;
  from_email: string;
  reply_to?: string | null;
  copied_to: string[];
  body: string;
  quoted: string;
  sender_confirmed?: boolean | null;
  author_name?: string | null;
  delivery?: "sending" | "sent" | "failed" | "unconfirmed" | null;
  delivery_problem?: string | null;
  answered_after_seconds?: number | null;
  attachments: BackendAttachment[];
  sent_at: string;
};

type BackendDetail = {
  thread: BackendThread;
  messages: BackendMessage[];
  customer?: {
    user_id: string;
    name: string;
    joined_at: string;
    order_count?: number | null;
    orders?: Array<{
      id: string;
      order_number: string;
      status: string;
      total_amount: number;
      created_at: string;
    }> | null;
  } | null;
  earlier: Array<{ id: string; subject: string; status: SupportChatStatus; last_message_at: string }>;
  history: Array<{ action: string; by: string; to?: string | null; at: string }>;
};

type BackendDesk = {
  people: Array<{
    id: string;
    name: string;
    open_conversations: number;
    replies: number;
    typical_reply_seconds?: number | null;
  }>;
  typical_reply_seconds?: number | null;
  oldest_waiting_since?: string | null;
  mailbox: {
    connected: boolean;
    address: string;
    checked_at?: string | null;
    problem?: string | null;
    problem_since?: string | null;
  };
};

export function mapSupportEmailThread(thread: BackendThread) {
  return {
    id: thread.id,
    subject: thread.subject || "No subject",
    customerEmail: thread.customer_email,
    customerName: thread.customer_name || thread.customer_email,
    status: thread.status,
    setAside: thread.set_aside ?? null,
    assigneeId: thread.assigned_admin_user_id ?? null,
    assigneeName: thread.assigned_admin_name ?? null,
    waitingSince: thread.waiting_since ?? null,
    unreadCount: thread.unread_count,
    messageCount: thread.message_count,
    lastMessageText: thread.last_message_text,
    lastMessageAt: thread.last_message_at,
  };
}

function mapDetail(detail: BackendDetail) {
  return {
    thread: mapSupportEmailThread(detail.thread),
    messages: detail.messages.map((message) => ({
      id: message.id,
      fromUs: message.direction === "out",
      fromName: message.from_name || message.from_email,
      fromEmail: message.from_email,
      replyTo: message.reply_to ?? null,
      copiedTo: message.copied_to,
      body: message.body,
      quoted: message.quoted,
      senderConfirmed: message.sender_confirmed ?? null,
      authorName: message.author_name ?? null,
      delivery: message.delivery ?? null,
      deliveryProblem: message.delivery_problem ?? null,
      answeredAfterSeconds: message.answered_after_seconds ?? null,
      attachments: message.attachments.map((file) => ({
        id: file.id,
        filename: file.filename,
        contentType: file.content_type,
        size: file.size,
        available: file.available,
      })),
      sentAt: message.sent_at,
    })),
    customer: detail.customer
      ? {
          userId: detail.customer.user_id,
          name: detail.customer.name,
          joinedAt: detail.customer.joined_at,
          orderCount: detail.customer.order_count ?? null,
          orders:
            detail.customer.orders?.map((order) => ({
              id: order.id,
              orderNumber: order.order_number,
              status: order.status,
              total: order.total_amount,
              createdAt: order.created_at,
            })) ?? null,
        }
      : null,
    earlier: detail.earlier.map((thread) => ({
      id: thread.id,
      subject: thread.subject || "No subject",
      status: thread.status,
      lastMessageAt: thread.last_message_at,
    })),
    history: detail.history,
  };
}

function mapDesk(desk: BackendDesk) {
  return {
    people: desk.people.map((person) => ({
      id: person.id,
      name: person.name,
      openConversations: person.open_conversations,
      replies: person.replies,
      typicalReplySeconds: person.typical_reply_seconds ?? null,
    })),
    typicalReplySeconds: desk.typical_reply_seconds ?? null,
    oldestWaitingSince: desk.oldest_waiting_since ?? null,
    mailbox: {
      connected: desk.mailbox.connected,
      address: desk.mailbox.address,
      problem: desk.mailbox.problem ?? null,
      problemSince: desk.mailbox.problem_since ?? null,
    },
  };
}

export type SupportEmailThread = ReturnType<typeof mapSupportEmailThread>;
export type SupportEmailDetail = ReturnType<typeof mapDetail>;
export type SupportEmailMessage = SupportEmailDetail["messages"][number];
export type SupportEmailAttachment = SupportEmailMessage["attachments"][number];
export type SupportDesk = ReturnType<typeof mapDesk>;
export type SupportEmailEvent = BackendThread;

export async function getSupportEmails(token: string, search = "") {
  const query = search ? `?q=${encodeURIComponent(search)}` : "";
  return (await requestJson<BackendThread[]>(`${BASE}${query}`, { token })).map(mapSupportEmailThread);
}

export async function getSupportDesk(token: string) {
  return mapDesk(await requestJson<BackendDesk>(`${BASE}/desk`, { token }));
}

export async function getSupportEmail(token: string, threadId: string) {
  return mapDetail(await requestJson<BackendDetail>(`${BASE}/${threadId}`, { token }));
}

export type SupportEmailReply = {
  body: string;
  files: File[];
  /** Made once per reply, so a second try can't send it twice. */
  clientKey: string;
  /** How many messages were on screen. The server refuses the reply if there are more. */
  seenCount: number;
};

export async function replyToSupportEmail(token: string, threadId: string, reply: SupportEmailReply) {
  const form = new FormData();
  form.append("body", reply.body);
  form.append("client_key", reply.clientKey);
  form.append("seen_count", String(reply.seenCount));
  for (const file of reply.files) form.append("files", file);
  return mapDetail(
    await requestJson<BackendDetail>(`${BASE}/${threadId}/reply`, { method: "POST", token, body: form }),
  );
}

export async function sendSupportReplyAgain(token: string, threadId: string, messageId: string, seenCount: number) {
  return mapDetail(
    await requestJson<BackendDetail>(`${BASE}/${threadId}/messages/${messageId}/send-again`, {
      method: "POST",
      token,
      body: JSON.stringify({ seen_count: seenCount }),
    }),
  );
}

async function change(token: string, path: string, method: "PATCH" | "POST", body: object) {
  return mapDetail(
    await requestJson<BackendDetail>(`${BASE}/${path}`, { method, token, body: JSON.stringify(body) }),
  );
}

export const setSupportEmailStatus = (token: string, id: string, status: "waiting_on_admin" | "resolved") =>
  change(token, `${id}/status`, "PATCH", { status });

export const setSupportEmailSpam = (token: string, id: string, spam: boolean) =>
  change(token, `${id}/spam`, "PATCH", { spam });

export const assignSupportEmail = (token: string, id: string, adminUserId: string) =>
  change(token, `${id}/assign`, "POST", { admin_user_id: adminUserId });

export async function assignSupportChat(token: string, threadId: string, adminUserId: string) {
  const thread = await requestJson<Parameters<typeof mapSupportChatThread>[0]>(
    `/chat/threads/${threadId}/assign`,
    { method: "POST", token, body: JSON.stringify({ admin_user_id: adminUserId }) },
  );
  return mapSupportChatThread(thread);
}

/** Attachments are private, so they need the admin's token and can't be a plain link. */
export async function fetchSupportAttachment(token: string, attachmentId: string) {
  const response = await fetch(`${API_BASE_URL}${BASE}/attachments/${attachmentId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("We couldn't open that file. Try again, or open the email in Gmail.");
  return response.blob();
}

/** A reply the team keeps to use again. `{name}` stands for the customer's first name. */
export type SavedReply = { id: string; title: string; body: string };
type SavedReplyInput = Pick<SavedReply, "title" | "body">;

const SAVED = `${BASE}/saved-replies`;
const asInput = ({ title, body }: SavedReplyInput) => JSON.stringify({ title, body });

export const getSavedReplies = (token: string) => requestJson<SavedReply[]>(SAVED, { token });

export const addSavedReply = (token: string, reply: SavedReplyInput) =>
  requestJson<SavedReply>(SAVED, { method: "POST", token, body: asInput(reply) });

export const changeSavedReply = (token: string, id: string, reply: SavedReplyInput) =>
  requestJson<SavedReply>(`${SAVED}/${id}`, { method: "PUT", token, body: asInput(reply) });

export const deleteSavedReply = (token: string, id: string) =>
  requestJson<void>(`${SAVED}/${id}`, { method: "DELETE", token });

import type { SupportEmailThread } from "@/api/supportEmailApi";
import type { SupportChatStatus, SupportChatThread } from "@/types";

/** A chat or an email, as one line of the support inbox. */
export type InboxItem = {
  key: string;
  kind: "chat" | "email";
  id: string;
  name: string;
  /** Who they are, under the name: "Customer", "Vendor, Avantex" or an email's subject. */
  about: string;
  isVendor: boolean;
  preview: string;
  status: SupportChatStatus;
  /** Spam and newsletters: listed on their own, nobody is waiting. */
  setAside: "spam" | "automatic" | null;
  assigneeId: string | null;
  assigneeName: string | null;
  unread: number;
  at: string;
  /** When the person started waiting for us. */
  waitingSince: string | null;
  searchText: string;
};

export type InboxFilter = SupportChatStatus | "all" | "set_aside";
/** Everybody's, the ones given to me, or one kind. */
export type InboxChannel = "all" | "mine" | "chat" | "email";

/** The queue first: what still needs an answer. */
export const INBOX_FILTERS: Array<{ value: InboxFilter; label: string; showsCount?: boolean }> = [
  { value: "waiting_on_admin", label: "To answer", showsCount: true },
  { value: "waiting_on_customer", label: "Answered", showsCount: true },
  { value: "resolved", label: "Resolved" },
  { value: "set_aside", label: "Spam" },
  { value: "all", label: "All" },
];

export const STATUS_LABEL: Record<SupportChatStatus, string> = {
  waiting_on_admin: "To answer",
  waiting_on_customer: "Answered",
  resolved: "Resolved",
};

export const STATUS_DOT: Record<SupportChatStatus, string> = {
  waiting_on_admin: "bg-warning",
  waiting_on_customer: "bg-info",
  resolved: "bg-success",
};

const ROLE = { customer: "Customer", vendor: "Vendor", admin: "Admin" } as const;

export const itemKey = (kind: InboxItem["kind"], id: string) => `${kind}:${id}`;

export function chatItem(thread: SupportChatThread): InboxItem {
  const status = thread.supportStatus ?? "waiting_on_admin";
  const at = thread.lastMessageAt ?? thread.updatedAt;
  const isVendor = thread.counterpart.role === "vendor";
  return {
    key: itemKey("chat", thread.id),
    kind: "chat",
    id: thread.id,
    name: thread.counterpart.name,
    about: thread.subject || `${ROLE[thread.counterpart.role]}, ${thread.store.title}`,
    isVendor,
    preview: thread.lastMessageText || "No messages yet",
    status,
    setAside: null,
    assigneeId: thread.assignedAdminUserId ?? thread.adminUserId,
    assigneeName: thread.assignedAdminName ?? null,
    unread: thread.unreadCount,
    at,
    waitingSince: status === "waiting_on_admin" ? at : null,
    searchText: [thread.counterpart.name, thread.subject, thread.lastMessageText, ROLE[thread.counterpart.role]]
      .join(" ")
      .toLowerCase(),
  };
}

export function emailItem(thread: SupportEmailThread): InboxItem {
  return {
    key: itemKey("email", thread.id),
    kind: "email",
    id: thread.id,
    name: thread.customerName,
    about: thread.subject,
    isVendor: false,
    preview: thread.lastMessageText,
    status: thread.status,
    setAside: thread.setAside,
    assigneeId: thread.assigneeId,
    assigneeName: thread.assigneeName,
    unread: thread.unreadCount,
    at: thread.lastMessageAt,
    waitingSince: thread.waitingSince,
    searchText: [thread.customerName, thread.customerEmail, thread.subject, thread.lastMessageText]
      .join(" ")
      .toLowerCase(),
  };
}

export function inFilter(item: InboxItem, filter: InboxFilter) {
  if (filter === "set_aside") return item.setAside !== null;
  return item.setAside === null && (filter === "all" || item.status === filter);
}

export const newestFirst = (left: InboxItem, right: InboxItem) =>
  new Date(right.at).getTime() - new Date(left.at).getTime();

/** Whoever has waited longest is answered first. */
export const longestWaitFirst = (left: InboxItem, right: InboxItem) =>
  new Date(left.waitingSince ?? left.at).getTime() - new Date(right.waitingSince ?? right.at).getTime();

/** "4 min", "3 h 20 min", "2 days": how long somebody waited. */
export function formatWait(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

export const waitedFor = (since: string) => formatWait((Date.now() - new Date(since).getTime()) / 1000);

export function formatListTime(value: string) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

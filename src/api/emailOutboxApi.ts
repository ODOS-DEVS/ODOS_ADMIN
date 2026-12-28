import { requestJson } from "@/api/client";

/** An email staging kept instead of sending (see the backend's email_outbox). */
export type OutboxEmail = {
  id: string;
  to_email: string;
  to_name: string | null;
  subject: string;
  /** The first six-digit number in the email, which is the code when there is one. */
  code: string | null;
  text: string;
  html: string;
  created_at: string;
};

export async function getEmailOutbox(token: string, to?: string) {
  const query = to?.trim() ? `?to=${encodeURIComponent(to.trim())}` : "";
  return requestJson<{ items: OutboxEmail[] }>(`/admin/email-outbox${query}`, { token });
}

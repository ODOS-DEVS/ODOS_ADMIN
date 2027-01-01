import { ADMIN_PAGE_SIZE, buildAdminListQuery } from "@/api/adminPagination";
import { requestJson } from "@/api/client";
import type { AdminListParams, AdminPage } from "@/types/pagination";

export type ReportTarget =
  | "chat_message"
  | "chat_thread"
  | "review"
  | "service_review"
  | "store"
  | "product"
  | "service";

export type ReportView = "open" | "closed";

export type ReportAction = "dismiss" | "hide" | "handled" | "restore";

export type ReportedMessage = {
  from_reporter: boolean;
  body: string;
  attachment_url?: string | null;
  attachment_type?: string | null;
  attachment_name?: string | null;
  sent_at: string;
};

/** The content as it read when it was reported. Which fields are set depends on what it was. */
export type ReportSnapshot = {
  title?: string | null;
  body?: string | null;
  reply?: string | null;
  rating?: number | null;
  price?: number | null;
  images?: string[];
  messages?: ReportedMessage[];
};

export type AdminReport = {
  id: string;
  target_type: ReportTarget;
  target_id: string;
  reason: string;
  note?: string | null;
  snapshot: ReportSnapshot;
  status: "open" | "dismissed" | "hidden" | "handled";
  reporter_user_id: string;
  reporter_name: string;
  reported_user_id?: string | null;
  reported_user_name?: string | null;
  store_id?: string | null;
  store_name?: string | null;
  /** Open reports about this same thing, this one included. */
  open_reports: number;
  resolved_by_name?: string | null;
  resolved_at?: string | null;
  created_at: string;
};

export function getReportsPage(token: string, view: ReportView, params: AdminListParams = {}) {
  const query = buildAdminListQuery({ limit: ADMIN_PAGE_SIZE, ...params });
  return requestJson<AdminPage<AdminReport>>(`/admin/reports${query}&view=${view}`, { token });
}

export async function getOpenReportCount(token: string) {
  return (await requestJson<{ open: number }>("/admin/reports/count", { token })).open;
}

export function resolveReport(token: string, reportId: string, action: ReportAction) {
  return requestJson<AdminReport>(`/admin/reports/${reportId}/resolve`, {
    method: "POST",
    token,
    body: JSON.stringify({ action }),
  });
}

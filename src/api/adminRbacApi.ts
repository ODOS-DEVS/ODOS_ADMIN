import { requestJson } from "@/api/client";

/**
 * Administrator and role management.
 *
 * Mirrors `app/routes/admin_rbac.py`. Everything here is a convenience for the
 * interface: the backend re-checks every permission on every call, so a client
 * that guessed wrong gets a 403 rather than an action.
 */

/* ---------- Wire shapes ---------- */

type BackendPermission = {
  code: string;
  module: string;
  action: string;
  label: string;
  description: string;
  is_sensitive: boolean;
};

type BackendPermissionModule = {
  module: string;
  label: string;
  permissions: BackendPermission[];
};

type BackendRole = {
  id: string;
  slug: string;
  name: string;
  description: string;
  is_system: boolean;
  is_active: boolean;
  permission_count: number;
  administrator_count: number;
  created_at: string;
  permission_codes?: string[];
  administrators?: { id: string; full_name: string; email: string; is_active: boolean }[];
};

type BackendAdministrator = {
  id: string;
  full_name: string;
  email: string;
  phone_number?: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  is_super_admin: boolean;
  is_role_managed: boolean;
  legacy_band?: string | null;
  roles: BackendRole[];
  created_at: string;
  last_login_at?: string | null;
  effective_permissions?: string[];
  overrides?: {
    permission_code: string;
    effect: string;
    reason?: string | null;
    created_at: string;
  }[];
  permission_sources?: Record<string, string[]>;
};

type BackendInvitation = {
  id: string;
  email: string;
  full_name: string;
  status: string;
  note?: string | null;
  roles: BackendRole[];
  expires_at: string;
  accepted_at?: string | null;
  revoked_at?: string | null;
  invited_by_name?: string | null;
  send_count: number;
  last_sent_at?: string | null;
  created_at: string;
};

/* ---------- Domain shapes ---------- */

export type Permission = {
  code: string;
  module: string;
  action: string;
  label: string;
  description: string;
  isSensitive: boolean;
};

export type PermissionModule = {
  module: string;
  label: string;
  permissions: Permission[];
};

export type AdminRole = {
  id: string;
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  isActive: boolean;
  permissionCount: number;
  administratorCount: number;
  createdAt: string;
  permissionCodes: string[];
  administrators: { id: string; fullName: string; email: string; isActive: boolean }[];
};

export type PermissionOverride = {
  permissionCode: string;
  effect: "grant" | "deny";
  reason: string | null;
  createdAt: string;
};

export type Administrator = {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  isSuperAdmin: boolean;
  /** True once roles decide this account's access rather than the legacy band. */
  isRoleManaged: boolean;
  legacyBand: string | null;
  roles: AdminRole[];
  createdAt: string;
  lastLoginAt: string | null;
  effectivePermissions: string[];
  overrides: PermissionOverride[];
  /** code -> what grants it ("Vendor Manager", "Granted directly"). */
  permissionSources: Record<string, string[]>;
};

export type Invitation = {
  id: string;
  email: string;
  fullName: string;
  status: string;
  note: string | null;
  roles: AdminRole[];
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  invitedByName: string | null;
  sendCount: number;
  lastSentAt: string | null;
  createdAt: string;
};

export type AdminOverview = {
  totalAdministrators: number;
  activeAdministrators: number;
  inactiveAdministrators: number;
  superAdmins: number;
  pendingInvitations: number;
  expiredInvitations: number;
  totalRoles: number;
  activeRoles: number;
};

export type MyPermissions = {
  isSuperAdmin: boolean;
  isRoleManaged: boolean;
  roles: string[];
  permissions: string[];
  modules: string[];
};

/* ---------- Mappers ---------- */

const mapPermission = (p: BackendPermission): Permission => ({
  code: p.code,
  module: p.module,
  action: p.action,
  label: p.label,
  description: p.description,
  isSensitive: p.is_sensitive,
});

const mapRole = (r: BackendRole): AdminRole => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  description: r.description ?? "",
  isSystem: r.is_system,
  isActive: r.is_active,
  permissionCount: r.permission_count ?? 0,
  administratorCount: r.administrator_count ?? 0,
  createdAt: r.created_at,
  permissionCodes: r.permission_codes ?? [],
  administrators: (r.administrators ?? []).map((a) => ({
    id: a.id,
    fullName: a.full_name,
    email: a.email,
    isActive: a.is_active,
  })),
});

const mapAdministrator = (a: BackendAdministrator): Administrator => ({
  id: a.id,
  fullName: a.full_name,
  email: a.email,
  phoneNumber: a.phone_number ?? null,
  avatarUrl: a.avatar_url ?? null,
  isActive: a.is_active,
  isSuperAdmin: a.is_super_admin,
  isRoleManaged: a.is_role_managed,
  legacyBand: a.legacy_band ?? null,
  roles: (a.roles ?? []).map(mapRole),
  createdAt: a.created_at,
  lastLoginAt: a.last_login_at ?? null,
  effectivePermissions: a.effective_permissions ?? [],
  overrides: (a.overrides ?? []).map((o) => ({
    permissionCode: o.permission_code,
    effect: (o.effect as "grant" | "deny") ?? "grant",
    reason: o.reason ?? null,
    createdAt: o.created_at,
  })),
  permissionSources: a.permission_sources ?? {},
});

const mapInvitation = (i: BackendInvitation): Invitation => ({
  id: i.id,
  email: i.email,
  fullName: i.full_name,
  status: i.status,
  note: i.note ?? null,
  roles: (i.roles ?? []).map(mapRole),
  expiresAt: i.expires_at,
  acceptedAt: i.accepted_at ?? null,
  revokedAt: i.revoked_at ?? null,
  invitedByName: i.invited_by_name ?? null,
  sendCount: i.send_count ?? 0,
  lastSentAt: i.last_sent_at ?? null,
  createdAt: i.created_at,
});

const json = (body: unknown) => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/* ---------- Calls ---------- */

export const getMyPermissions = (token: string) =>
  requestJson<{
    is_super_admin: boolean;
    is_role_managed: boolean;
    roles: string[];
    permissions: string[];
    modules: string[];
  }>("/admin/me/permissions", { token }).then((r) => ({
    isSuperAdmin: r.is_super_admin,
    isRoleManaged: r.is_role_managed,
    roles: r.roles ?? [],
    permissions: r.permissions ?? [],
    modules: r.modules ?? [],
  }));

export const getPermissionCatalogue = (token: string) =>
  requestJson<BackendPermissionModule[]>("/admin/permissions/catalogue", { token }).then((rows) =>
    rows.map((m) => ({
      module: m.module,
      label: m.label,
      permissions: m.permissions.map(mapPermission),
    })),
  );

export const getAdminOverview = (token: string) =>
  requestJson<Record<string, number>>("/admin/administration/overview", { token }).then((r) => ({
    totalAdministrators: r.total_administrators ?? 0,
    activeAdministrators: r.active_administrators ?? 0,
    inactiveAdministrators: r.inactive_administrators ?? 0,
    superAdmins: r.super_admins ?? 0,
    pendingInvitations: r.pending_invitations ?? 0,
    expiredInvitations: r.expired_invitations ?? 0,
    totalRoles: r.total_roles ?? 0,
    activeRoles: r.active_roles ?? 0,
  }));

export const getAdministrators = (
  token: string,
  params: { search?: string; roleId?: string; status?: string } = {},
) => {
  const qs = new URLSearchParams();
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.roleId) qs.set("role_id", params.roleId);
  if (params.status && params.status !== "all") qs.set("status", params.status);
  const suffix = qs.toString() ? `?${qs}` : "";
  return requestJson<BackendAdministrator[]>(`/admin/administrators${suffix}`, { token }).then(
    (rows) => rows.map(mapAdministrator),
  );
};

export const getAdministrator = (token: string, id: string) =>
  requestJson<BackendAdministrator>(`/admin/administrators/${id}`, { token }).then(
    mapAdministrator,
  );

export const updateAdministrator = (
  token: string,
  id: string,
  changes: { fullName?: string; phoneNumber?: string | null },
) =>
  requestJson<BackendAdministrator>(`/admin/administrators/${id}`, {
    token,
    method: "PATCH",
    ...json({ full_name: changes.fullName, phone_number: changes.phoneNumber }),
  }).then(mapAdministrator);

export const assignRoles = (token: string, id: string, roleIds: string[]) =>
  requestJson<BackendAdministrator>(`/admin/administrators/${id}/roles`, {
    token,
    method: "PUT",
    ...json({ role_ids: roleIds }),
  }).then(mapAdministrator);

export const setOverride = (
  token: string,
  id: string,
  permissionCode: string,
  effect: "grant" | "deny",
  reason?: string | null,
) =>
  requestJson<BackendAdministrator>(`/admin/administrators/${id}/overrides`, {
    token,
    method: "PUT",
    ...json({ permission_code: permissionCode, effect, reason: reason ?? null }),
  }).then(mapAdministrator);

export const clearOverride = (token: string, id: string, permissionCode: string) =>
  requestJson<BackendAdministrator>(
    `/admin/administrators/${id}/overrides/${encodeURIComponent(permissionCode)}`,
    { token, method: "DELETE" },
  ).then(mapAdministrator);

export const setAdministratorActive = (
  token: string,
  id: string,
  active: boolean,
  reason: string,
) =>
  requestJson<BackendAdministrator>(
    `/admin/administrators/${id}/${active ? "reactivate" : "deactivate"}`,
    { token, method: "POST", ...json({ reason }) },
  ).then(mapAdministrator);

export const getRoles = (token: string) =>
  requestJson<BackendRole[]>("/admin/roles", { token }).then((rows) => rows.map(mapRole));

export const getRole = (token: string, id: string) =>
  requestJson<BackendRole>(`/admin/roles/${id}`, { token }).then(mapRole);

export const createRole = (
  token: string,
  input: { name: string; description: string; permissionCodes: string[] },
) =>
  requestJson<BackendRole>("/admin/roles", {
    token,
    method: "POST",
    ...json({
      name: input.name,
      description: input.description,
      permission_codes: input.permissionCodes,
    }),
  }).then(mapRole);

export const updateRole = (
  token: string,
  id: string,
  changes: {
    name?: string;
    description?: string;
    isActive?: boolean;
    permissionCodes?: string[];
  },
) =>
  requestJson<BackendRole>(`/admin/roles/${id}`, {
    token,
    method: "PATCH",
    ...json({
      name: changes.name,
      description: changes.description,
      is_active: changes.isActive,
      permission_codes: changes.permissionCodes,
    }),
  }).then(mapRole);

export const duplicateRole = (token: string, id: string) =>
  requestJson<BackendRole>(`/admin/roles/${id}/duplicate`, { token, method: "POST" }).then(mapRole);

export const deleteRole = (token: string, id: string) =>
  requestJson<{ message: string }>(`/admin/roles/${id}`, { token, method: "DELETE" });

export const getInvitations = (token: string, status?: string) => {
  const suffix = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
  return requestJson<BackendInvitation[]>(`/admin/invitations${suffix}`, { token }).then((rows) =>
    rows.map(mapInvitation),
  );
};

export const createInvitation = (
  token: string,
  input: { fullName: string; email: string; roleIds: string[]; note?: string | null },
) =>
  requestJson<BackendInvitation>("/admin/invitations", {
    token,
    method: "POST",
    ...json({
      full_name: input.fullName,
      email: input.email,
      role_ids: input.roleIds,
      note: input.note ?? null,
    }),
  }).then(mapInvitation);

export const resendInvitation = (token: string, id: string) =>
  requestJson<BackendInvitation>(`/admin/invitations/${id}/resend`, {
    token,
    method: "POST",
  }).then(mapInvitation);

export const revokeInvitation = (token: string, id: string) =>
  requestJson<BackendInvitation>(`/admin/invitations/${id}/revoke`, {
    token,
    method: "POST",
  }).then(mapInvitation);

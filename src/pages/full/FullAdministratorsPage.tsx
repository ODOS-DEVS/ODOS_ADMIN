import { ShieldCheck, UserPlus, Users, MailWarning } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createInvitation,
  getAdminOverview,
  getAdministrators,
  getInvitations,
  getRoles,
  resendInvitation,
  revokeInvitation,
  setAdministratorActive,
  type AdminOverview,
  type AdminRole,
  type Administrator,
  type Invitation,
} from "@/api/adminRbacApi";
import { AdminFullHeader } from "@/components/admin/AdminShell";
import { AdministratorDrawer } from "@/components/administration/AdministratorDrawer";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { MetricStat } from "@/components/directory/MetricStat";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { FormField } from "@/components/ui/FormField";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Deactivated" },
];

const inputClass =
  "w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-textStrong outline-none focus:border-accent";

/**
 * Who can administer ODOS, and what each of them may do.
 *
 * Two lists, because they answer two different questions: who has access now,
 * and who has been offered it but not taken it up. An invitation is not an
 * account — it creates one only when the person accepts — so showing them in
 * the same table would overstate how many administrators exist.
 *
 * Every action here is also permission-gated server-side. The buttons check
 * `can(...)` so people are not offered things that will fail, but that is a
 * courtesy, not the control.
 */
export function FullAdministratorsPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { can, isSuperAdmin } = useAdminPermissions();

  const [admins, setAdmins] = useState<Administrator[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");

  const [selected, setSelected] = useState<Administrator | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | {
    title: string;
    description: string;
    confirmLabel: string;
    needsReason: boolean;
    run: (reason: string) => Promise<unknown>;
  }>(null);
  const [confirmReason, setConfirmReason] = useState("");

  const [invite, setInvite] = useState({ fullName: "", email: "", note: "", roleIds: [] as string[] });

  const load = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      const [a, i, r, o] = await Promise.all([
        getAdministrators(token, {
          search: query,
          status: statusFilter,
          roleId: roleFilter === "all" ? undefined : roleFilter,
        }),
        getInvitations(token).catch(() => [] as Invitation[]),
        getRoles(token).catch(() => [] as AdminRole[]),
        getAdminOverview(token).catch(() => null),
      ]);
      setAdmins(a);
      setInvitations(i);
      setRoles(r);
      setOverview(o);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, [token, query, statusFilter, roleFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const pendingInvitations = useMemo(
    () => invitations.filter((i) => i.status === "pending"),
    [invitations],
  );

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      showToast({ title: success, tone: "success" });
      await load();
      setConfirm(null);
      setConfirmReason("");
    } catch (err) {
      showToast({
        title: "That didn't work",
        description: err instanceof Error ? err.message : undefined,
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const submitInvite = () =>
    run(
      () =>
        createInvitation(token!, {
          fullName: invite.fullName.trim(),
          email: invite.email.trim(),
          roleIds: invite.roleIds,
          note: invite.note.trim() || null,
        }),
      `Invitation sent to ${invite.email.trim()}`,
    ).then(() => {
      setInviteOpen(false);
      setInvite({ fullName: "", email: "", note: "", roleIds: [] });
    });

  const inviteRoleNames = roles
    .filter((r) => invite.roleIds.includes(r.id))
    .map((r) => r.name);

  return (
    <div className="space-y-5">
      <AdminFullHeader
        eyebrow="Administration"
        title="Administrators"
        description="Who can administer ODOS, what each of them may do, and who has been invited."
        backRoute="/dashboard"
        backLabel="Dashboard"
        onRefresh={() => void load()}
        refreshing={isLoading}
        actions={
          can("admins.invite") ? (
            <Button leftIcon={<UserPlus className="size-4" />} onClick={() => setInviteOpen(true)}>
              Invite administrator
            </Button>
          ) : null
        }
      />

      {overview ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-card border border-line bg-line">
          <MetricStat
            label="Administrators"
            value={overview.totalAdministrators.toLocaleString()}
            icon={Users}
            caption={`${overview.activeAdministrators} active · ${overview.inactiveAdministrators} deactivated`}
            animationDelay={40}
          />
          <MetricStat
            label="Super admins"
            value={overview.superAdmins.toLocaleString()}
            icon={ShieldCheck}
            tone="info"
            caption="Full, unrestricted access"
            animationDelay={80}
          />
          <MetricStat
            label="Pending invitations"
            value={overview.pendingInvitations.toLocaleString()}
            icon={MailWarning}
            tone={overview.pendingInvitations > 0 ? "warning" : "default"}
            caption={
              overview.expiredInvitations > 0
                ? `${overview.expiredInvitations} expired`
                : "No expired invitations"
            }
            animationDelay={120}
          />
          <MetricStat
            label="Roles"
            value={overview.totalRoles.toLocaleString()}
            icon={ShieldCheck}
            caption={`${overview.activeRoles} active`}
            animationDelay={160}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or email"
          className="h-10 py-0 sm:w-72"
        />
        <FilterSelect
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          options={STATUS_OPTIONS}
        />
        <FilterSelect
          value={roleFilter}
          onChange={(event) => setRoleFilter(event.target.value)}
          options={[
            { value: "all", label: "All roles" },
            ...roles.map((r) => ({ value: r.id, label: r.name })),
          ]}
        />
      </div>

      <DirectorySection
        cardTitle="Administrators"
        count={admins.length}
        data={admins}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        error={error?.message ?? null}
        onRetry={() => void load()}
        emptyTitle="No administrators match"
        emptyDescription="Try a different search, status or role."
        columns={[
          {
            key: "person",
            header: "Administrator",
            render: (row) => (
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar name={row.fullName} imageUrl={row.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.fullName}</p>
                  <p className="truncate text-xs text-textMuted">{row.email}</p>
                </div>
              </div>
            ),
          },
          {
            key: "roles",
            header: "Access",
            render: (row) =>
              row.isSuperAdmin ? (
                <StatePill tone="info" label="Super admin" />
              ) : row.roles.length ? (
                <div className="flex flex-wrap gap-1">
                  {row.roles.map((r) => (
                    <StatePill key={r.id} tone="neutral" label={r.name} />
                  ))}
                </div>
              ) : row.legacyBand ? (
                <StatePill tone="warning" label={`Legacy: ${row.legacyBand}`} />
              ) : (
                <span className="text-xs text-textMuted">No roles</span>
              ),
          },
          {
            key: "status",
            header: "Status",
            render: (row) => (
              <StatePill
                tone={row.isActive ? "success" : "danger"}
                label={row.isActive ? "Active" : "Deactivated"}
              />
            ),
          },
          {
            key: "added",
            header: "Added",
            render: (row) => <span className="text-xs">{formatDate(row.createdAt)}</span>,
          },
          {
            key: "actions",
            header: "",
            render: (row) => (
              <Button variant="secondary" onClick={() => setSelected(row)}>
                Manage
              </Button>
            ),
          },
        ]}
      />

      {pendingInvitations.length > 0 || invitations.length > 0 ? (
        <DirectorySection
          cardTitle="Invitations"
          count={invitations.length}
          data={invitations}
          keyExtractor={(row) => row.id}
          isLoading={false}
          emptyTitle="No invitations"
          emptyDescription="Nobody has been invited yet."
          columns={[
            {
              key: "who",
              header: "Invited",
              render: (row) => (
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.fullName}</p>
                  <p className="truncate text-xs text-textMuted">{row.email}</p>
                </div>
              ),
            },
            {
              key: "access",
              header: "Will receive",
              render: (row) =>
                row.roles.length ? (
                  <div className="flex flex-wrap gap-1">
                    {row.roles.map((r) => (
                      <StatePill key={r.id} tone="neutral" label={r.name} />
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-textMuted">No roles</span>
                ),
            },
            {
              key: "status",
              header: "Status",
              render: (row) => (
                <div className="space-y-1">
                  <StatePill
                    tone={
                      row.status === "pending"
                        ? "warning"
                        : row.status === "accepted"
                          ? "success"
                          : "neutral"
                    }
                    label={row.status}
                  />
                  {row.status === "pending" ? (
                    <p className="text-xs text-textMuted">Expires {formatDate(row.expiresAt)}</p>
                  ) : null}
                </div>
              ),
            },
            {
              key: "sent",
              header: "Sent",
              render: (row) => (
                <span className="text-xs">
                  {formatDate(row.createdAt)}
                  {row.sendCount > 1 ? ` · ${row.sendCount}×` : ""}
                </span>
              ),
            },
            {
              key: "actions",
              header: "",
              render: (row) =>
                row.status === "pending" && can("admins.invite") ? (
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void run(
                          () => resendInvitation(token!, row.id),
                          `Invitation resent to ${row.email}`,
                        )
                      }
                    >
                      Resend
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        setConfirm({
                          title: `Revoke the invitation to ${row.email}?`,
                          description:
                            "The link in their email stops working immediately. You can invite them again afterwards.",
                          confirmLabel: "Revoke invitation",
                          needsReason: false,
                          run: () => revokeInvitation(token!, row.id),
                        })
                      }
                    >
                      Revoke
                    </Button>
                  </div>
                ) : null,
            },
          ]}
        />
      ) : null}

      <AdministratorDrawer
        administrator={selected}
        roles={roles}
        open={selected !== null}
        canAssignRoles={can("admins.assign_roles")}
        canManagePermissions={can("admins.manage_permissions")}
        canDeactivate={can("admins.deactivate")}
        isSuperAdminViewer={isSuperAdmin}
        onClose={() => setSelected(null)}
        onChanged={(updated) => {
          setSelected(updated);
          void load();
        }}
        onDeactivate={(administrator, active) =>
          setConfirm({
            title: active
              ? `Reactivate ${administrator.fullName}?`
              : `Deactivate ${administrator.fullName}?`,
            description: active
              ? "They will be able to sign in again with the access they had."
              : "They are signed out of the admin panel and cannot sign back in until reactivated.",
            confirmLabel: active ? "Reactivate" : "Deactivate",
            needsReason: true,
            run: (reason) => setAdministratorActive(token!, administrator.id, active, reason),
          })
        }
      />

      {/* Invite */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite an administrator"
        description="They receive an email and choose their own password. No account exists until they accept."
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setInviteOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              isLoading={busy}
              disabled={!invite.fullName.trim() || !invite.email.trim()}
              onClick={() => void submitInvite()}
            >
              Send invitation
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <FormField label="Full name" required htmlFor="invite-name">
            <input
              id="invite-name"
              className={inputClass}
              value={invite.fullName}
              onChange={(e) => setInvite({ ...invite, fullName: e.target.value })}
              maxLength={160}
            />
          </FormField>
          <FormField
            label="Email address"
            required
            htmlFor="invite-email"
            helper="The invitation goes here, and this becomes their sign-in address."
          >
            <input
              id="invite-email"
              type="email"
              className={inputClass}
              value={invite.email}
              onChange={(e) => setInvite({ ...invite, email: e.target.value })}
              maxLength={255}
            />
          </FormField>

          <FormField
            label="Roles"
            helper="You can only grant access you hold yourself. Leave empty to invite with no access and assign it later."
          >
            <div className="max-h-56 space-y-1 overflow-y-auto rounded-control border border-line p-2">
              {roles
                .filter((r) => r.isActive)
                .map((role) => {
                  const checked = invite.roleIds.includes(role.id);
                  return (
                    <label
                      key={role.id}
                      className="flex cursor-pointer items-start gap-2.5 rounded-control px-2 py-1.5 hover:bg-surfaceMuted"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 shrink-0 accent-accent"
                        checked={checked}
                        onChange={(e) =>
                          setInvite({
                            ...invite,
                            roleIds: e.target.checked
                              ? [...invite.roleIds, role.id]
                              : invite.roleIds.filter((id) => id !== role.id),
                          })
                        }
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-textStrong">{role.name}</span>
                        <span className="block text-xs text-textMuted">
                          {role.description || `${role.permissionCount} permissions`}
                        </span>
                      </span>
                    </label>
                  );
                })}
            </div>
          </FormField>

          {inviteRoleNames.length > 0 ? (
            <div className="rounded-control border border-line bg-surfaceMuted p-3 text-sm">
              <p className="font-medium text-textStrong">They will be able to act as:</p>
              <p className="mt-1 text-textMuted">{inviteRoleNames.join(", ")}</p>
            </div>
          ) : null}

          <FormField label="Internal note" optional htmlFor="invite-note">
            <textarea
              id="invite-note"
              className={`${inputClass} h-16 resize-y`}
              value={invite.note}
              onChange={(e) => setInvite({ ...invite, note: e.target.value })}
              maxLength={500}
              placeholder="What are they being brought in to do?"
            />
          </FormField>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        description={confirm?.description ?? ""}
        confirmLabel={confirm?.confirmLabel ?? "Confirm"}
        confirmVariant="danger"
        isLoading={busy}
        onClose={() => {
          setConfirm(null);
          setConfirmReason("");
        }}
        onConfirm={() => confirm && void run(() => confirm.run(confirmReason.trim()), confirm.title)}
        extraContent={
          confirm?.needsReason ? (
            <FormField
              label="Reason"
              required
              htmlFor="confirm-reason"
              helper="Recorded in the audit trail, because 'why is this person locked out' is the first question asked afterwards."
            >
              <textarea
                id="confirm-reason"
                className={`${inputClass} h-16 resize-y`}
                value={confirmReason}
                onChange={(e) => setConfirmReason(e.target.value)}
                maxLength={500}
              />
            </FormField>
          ) : undefined
        }
      />
    </div>
  );
}

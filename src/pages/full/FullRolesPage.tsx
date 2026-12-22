import { Copy, Plus, ShieldCheck, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createRole,
  deleteRole,
  duplicateRole,
  getPermissionCatalogue,
  getRole,
  getRoles,
  updateRole,
  type AdminRole,
  type PermissionModule,
} from "@/api/adminRbacApi";
import { AdminFullHeader } from "@/components/admin/AdminShell";
import { PermissionEditor } from "@/components/administration/PermissionEditor";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { MetricStat } from "@/components/directory/MetricStat";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField } from "@/components/ui/FormField";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useEffectivePermissions } from "@/hooks/useEffectivePermissions";
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";

const inputClass =
  "w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-textStrong outline-none focus:border-accent";

type Draft = {
  id: string | null;
  name: string;
  description: string;
  isActive: boolean;
  permissions: Set<string>;
};

const emptyDraft = (): Draft => ({
  id: null,
  name: "",
  description: "",
  isActive: true,
  permissions: new Set(),
});

/**
 * Roles, and the permissions behind each one.
 *
 * A role is a job description, not a convenience grouping, so the editor leads
 * with the name and the sentence explaining who it is for — the Super Admin
 * assigning it months from now needs to know what it was meant to cover.
 *
 * System roles can be edited but not deleted, and a role that is in use cannot
 * be deleted at all: the confirmation names the people who would lose access
 * instead of discovering it for them afterwards.
 */
export function FullRolesPage() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { can } = useAdminPermissions();
  const live = useEffectivePermissions();

  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [catalogue, setCatalogue] = useState<PermissionModule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminRole | null>(null);

  const canManage = can("admins.manage_permissions");

  // A role cannot grant what its author does not hold — otherwise role editing
  // becomes a self-promotion route. The server enforces this; the editor just
  // shows which boxes will not move.
  const ungrantable = useMemo(() => {
    if (live.isUnknown || live.data?.isSuperAdmin) return new Set<string>();
    const held = new Set(live.data?.permissions ?? []);
    return new Set(
      catalogue.flatMap((m) => m.permissions.map((p) => p.code)).filter((c) => !held.has(c)),
    );
  }, [catalogue, live.data, live.isUnknown]);

  const load = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    try {
      setRoles(await getRoles(token));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  // The permission catalogue is a fixed list that only changes when the backend
  // ships new permissions, so it is fetched once per visit and never refetched
  // alongside the roles.
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getPermissionCatalogue(token)
      .then((c) => {
        if (!cancelled) setCatalogue(c);
      })
      .catch(() => {
        if (!cancelled) setCatalogue([]);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      showToast({ title: success, tone: "success" });
      await load();
      setDraft(null);
      setConfirmDelete(null);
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

  const openEditor = async (role?: AdminRole) => {
    if (!role) {
      setDraft(emptyDraft());
      return;
    }
    // The list payload carries counts, not codes; fetch the full role so the
    // editor opens on what the role actually grants rather than on nothing.
    try {
      const full = await getRole(token!, role.id);
      setDraft({
        id: full.id,
        name: full.name,
        description: full.description,
        isActive: full.isActive,
        permissions: new Set(full.permissionCodes),
      });
    } catch (err) {
      showToast({
        title: "Couldn't open that role",
        description: err instanceof Error ? err.message : undefined,
        tone: "error",
      });
    }
  };

  const save = () => {
    if (!draft) return;
    const payload = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      permissionCodes: [...draft.permissions],
    };
    return draft.id
      ? run(
          () => updateRole(token!, draft.id!, { ...payload, isActive: draft.isActive }),
          `${payload.name} updated`,
        )
      : run(() => createRole(token!, payload), `${payload.name} created`);
  };

  const totals = useMemo(
    () => ({
      total: roles.length,
      active: roles.filter((r) => r.isActive).length,
      system: roles.filter((r) => r.isSystem).length,
      assigned: roles.reduce((sum, r) => sum + r.administratorCount, 0),
    }),
    [roles],
  );

  return (
    <div className="space-y-5">
      <AdminFullHeader
        eyebrow="Administration"
        title="Roles & permissions"
        description="What each job on the platform is allowed to do."
        backRoute="/administrators/full"
        backLabel="Administrators"
        onRefresh={() => void load()}
        refreshing={isLoading}
        actions={
          canManage ? (
            <Button leftIcon={<Plus className="size-4" />} onClick={() => void openEditor()}>
              New role
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-card border border-line bg-line">
        <MetricStat
          label="Roles"
          value={totals.total.toLocaleString()}
          icon={ShieldCheck}
          caption={`${totals.active} active`}
          animationDelay={40}
        />
        <MetricStat
          label="Built-in"
          value={totals.system.toLocaleString()}
          icon={ShieldCheck}
          tone="info"
          caption="Shipped with ODOS; editable, not deletable"
          animationDelay={80}
        />
        <MetricStat
          label="Custom"
          value={(totals.total - totals.system).toLocaleString()}
          icon={Plus}
          caption="Created by your team"
          animationDelay={120}
        />
        <MetricStat
          label="Assignments"
          value={totals.assigned.toLocaleString()}
          icon={Users}
          caption="Administrator-to-role links"
          animationDelay={160}
        />
      </div>

      <DirectorySection
        cardTitle="Roles"
        count={roles.length}
        data={roles}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        error={error?.message ?? null}
        onRetry={() => void load()}
        emptyTitle="No roles yet"
        emptyDescription="Create one to start delegating."
        columns={[
          {
            key: "role",
            header: "Role",
            render: (row) => (
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 font-medium">
                  {row.name}
                  {row.isSystem ? <StatePill tone="info" label="Built-in" /> : null}
                  {!row.isActive ? <StatePill tone="neutral" label="Inactive" /> : null}
                </p>
                <p className="mt-0.5 max-w-prose text-xs text-textMuted">
                  {row.description || "—"}
                </p>
              </div>
            ),
          },
          {
            key: "permissions",
            header: "Permissions",
            render: (row) => (
              <span className="text-sm tabular-nums">{row.permissionCount}</span>
            ),
          },
          {
            key: "people",
            header: "In use by",
            render: (row) =>
              row.administratorCount === 0 ? (
                <span className="text-xs text-textMuted">Nobody</span>
              ) : (
                <span className="text-sm tabular-nums">
                  {row.administratorCount} administrator
                  {row.administratorCount === 1 ? "" : "s"}
                </span>
              ),
          },
          {
            key: "created",
            header: "Created",
            render: (row) => <span className="text-xs">{formatDate(row.createdAt)}</span>,
          },
          {
            key: "actions",
            header: "",
            render: (row) => (
              <div className="flex flex-nowrap items-center justify-end gap-2">
                <Button variant="secondary" onClick={() => void openEditor(row)}>
                  {canManage ? "Edit" : "View"}
                </Button>
                {canManage ? (
                  <>
                    <Button
                      variant="ghost"
                      className="px-3"
                      aria-label={`Duplicate ${row.name}`}
                      title={`Duplicate ${row.name}`}
                      onClick={() =>
                        void run(() => duplicateRole(token!, row.id), `${row.name} duplicated`)
                      }
                    >
                      <Copy className="size-4" aria-hidden />
                    </Button>
                    {!row.isSystem ? (
                      <Button variant="ghost" onClick={() => setConfirmDelete(row)}>
                        Delete
                      </Button>
                    ) : null}
                  </>
                ) : null}
              </div>
            ),
          },
        ]}
      />

      {/* Role editor */}
      <Modal
        open={draft !== null}
        onClose={() => setDraft(null)}
        size="lg"
        title={draft?.id ? `Edit ${draft.name || "role"}` : "New role"}
        description="A role is a job. Name it for the responsibility, not for the person holding it."
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>
              Cancel
            </Button>
            {canManage ? (
              <Button
                isLoading={busy}
                disabled={!draft?.name.trim()}
                onClick={() => void save()}
              >
                {draft?.id ? "Save role" : "Create role"}
              </Button>
            ) : null}
          </div>
        }
      >
        {draft ? (
          <div className="space-y-4">
            <FormField label="Name" required htmlFor="role-name">
              <input
                id="role-name"
                className={inputClass}
                value={draft.name}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                maxLength={80}
                placeholder="e.g. Vendor Manager"
              />
            </FormField>

            <FormField
              label="What is this role for?"
              htmlFor="role-description"
              helper="Shown wherever the role is assigned."
            >
              <textarea
                id="role-description"
                className={`${inputClass} h-16 resize-y`}
                value={draft.description}
                disabled={!canManage}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                maxLength={300}
                placeholder="Reviews vendor applications and manages store accounts."
              />
            </FormField>

            {draft.id ? (
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-accent"
                  checked={draft.isActive}
                  disabled={!canManage}
                  onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                />
                <span>
                  <span className="block text-sm font-medium text-textStrong">Active</span>
                  <span className="block text-xs text-textMuted">
                    An inactive role grants nothing and cannot be newly assigned. Anyone already
                    holding it keeps the row but loses the access.
                  </span>
                </span>
              </label>
            ) : null}

            <div>
              <p className="mb-2 text-sm font-semibold text-textStrong">Permissions</p>
              <PermissionEditor
                catalogue={catalogue}
                selected={draft.permissions}
                disabled={!canManage}
                ungrantable={ungrantable}
                onChange={(permissions) => setDraft({ ...draft, permissions })}
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmDelete !== null}
        title={`Delete the ${confirmDelete?.name ?? ""} role?`}
        description={
          confirmDelete?.administratorCount
            ? `${confirmDelete.administratorCount} administrator${
                confirmDelete.administratorCount === 1 ? "" : "s"
              } currently hold this role and would lose the access it grants. Reassign them first.`
            : "Nobody holds this role, so nothing changes for anyone. This cannot be undone."
        }
        confirmLabel="Delete role"
        confirmVariant="danger"
        isLoading={busy}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() =>
          confirmDelete &&
          void run(() => deleteRole(token!, confirmDelete.id), `${confirmDelete.name} deleted`)
        }
      />
    </div>
  );
}

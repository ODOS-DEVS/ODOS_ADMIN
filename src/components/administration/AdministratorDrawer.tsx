import { useEffect, useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";

import {
  assignRoles,
  clearOverride,
  getPermissionCatalogue,
  setOverride,
  type AdminRole,
  type Administrator,
  type PermissionModule,
} from "@/api/adminRbacApi";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";

type Props = {
  administrator: Administrator | null;
  roles: AdminRole[];
  open: boolean;
  canAssignRoles: boolean;
  canManagePermissions: boolean;
  canDeactivate: boolean;
  isSuperAdminViewer: boolean;
  onClose: () => void;
  onChanged: (updated: Administrator) => void;
  onDeactivate: (administrator: Administrator, active: boolean) => void;
};

/**
 * One administrator: their roles, what those add up to, and the exceptions.
 *
 * The permission list is read-only here and deliberately so. Permissions come
 * from roles; editing them one by one on a person is the exception, and it is
 * offered as an explicit override with a reason rather than as a tick box that
 * silently diverges from the role everyone else shares.
 *
 * Each permission shows where it comes from, because "untick vendors.approve"
 * does nothing if the Vendor Manager role is what grants it — and a Super
 * Admin who cannot see that will assume the save failed.
 */
export function AdministratorDrawer({
  administrator,
  roles,
  open,
  canAssignRoles,
  canManagePermissions,
  canDeactivate,
  isSuperAdminViewer,
  onClose,
  onChanged,
  onDeactivate,
}: Props) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const [catalogue, setCatalogue] = useState<PermissionModule[]>([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [overrideCode, setOverrideCode] = useState("");

  useEffect(() => {
    setSelectedRoleIds(administrator?.roles.map((r) => r.id) ?? []);
  }, [administrator?.id, administrator?.roles]);

  useEffect(() => {
    if (!open || !token || catalogue.length) return;
    getPermissionCatalogue(token).then(setCatalogue).catch(() => setCatalogue([]));
  }, [open, token, catalogue.length]);

  const held = useMemo(
    () => new Set(administrator?.effectivePermissions ?? []),
    [administrator?.effectivePermissions],
  );
  const denied = useMemo(
    () =>
      new Set(
        (administrator?.overrides ?? [])
          .filter((o) => o.effect === "deny")
          .map((o) => o.permissionCode),
      ),
    [administrator?.overrides],
  );

  const rolesChanged = useMemo(() => {
    const current = new Set(administrator?.roles.map((r) => r.id) ?? []);
    return (
      current.size !== selectedRoleIds.length ||
      selectedRoleIds.some((id) => !current.has(id))
    );
  }, [administrator?.roles, selectedRoleIds]);

  if (!administrator) return null;

  const run = async (action: () => Promise<Administrator>, success: string) => {
    setBusy(true);
    try {
      const updated = await action();
      showToast({ title: success, tone: "success" });
      onChanged(updated);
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

  const sensitiveHeld = catalogue
    .flatMap((m) => m.permissions)
    .filter((p) => p.isSensitive && held.has(p.code));

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={administrator.fullName}
      description={administrator.email}
      footer={
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            {canDeactivate && !administrator.isSuperAdmin ? (
              <Button
                variant={administrator.isActive ? "danger" : "secondary"}
                onClick={() => onDeactivate(administrator, !administrator.isActive)}
                disabled={busy}
              >
                {administrator.isActive ? "Deactivate" : "Reactivate"}
              </Button>
            ) : null}
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Close
            </Button>
            {canAssignRoles && !administrator.isSuperAdmin ? (
              <Button
                isLoading={busy}
                disabled={!rolesChanged}
                onClick={() =>
                  void run(
                    () => assignRoles(token!, administrator.id, selectedRoleIds),
                    "Roles updated",
                  )
                }
              >
                {rolesChanged ? "Save roles" : "No changes"}
              </Button>
            ) : null}
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatePill
            tone={administrator.isActive ? "success" : "danger"}
            label={administrator.isActive ? "Active" : "Deactivated"}
          />
          {administrator.isSuperAdmin ? <StatePill tone="info" label="Super admin" /> : null}
          {administrator.legacyBand ? (
            <StatePill tone="warning" label={`Legacy band: ${administrator.legacyBand}`} />
          ) : null}
          <span className="text-xs text-textMuted">
            Added {formatDate(administrator.createdAt)}
            {administrator.lastLoginAt ? ` · last seen ${formatDate(administrator.lastLoginAt)}` : ""}
          </span>
        </div>

        {administrator.isSuperAdmin ? (
          <div className="flex gap-3 rounded-control border border-info/30 bg-info-soft p-3 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <p className="text-textMuted">
              Super admin access comes from the account itself, not from a role, so roles and
              overrides do not change what this person can do. That is deliberate: it means no
              role edit can lock the platform&apos;s owner out.
            </p>
          </div>
        ) : null}

        {administrator.legacyBand ? (
          <div className="flex gap-3 rounded-control border border-warning/40 bg-warning-soft p-3 text-sm">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
            <p className="text-textMuted">
              This account still runs on the old <strong>{administrator.legacyBand}</strong>{" "}
              permission band. Assigning any role moves it onto the new system permanently — and
              removing every role then genuinely revokes access, which the band cannot do.
            </p>
          </div>
        ) : null}

        {/* Roles */}
        {!administrator.isSuperAdmin ? (
          <section>
            <h3 className="text-sm font-semibold text-textStrong">Roles</h3>
            <p className="mt-0.5 text-xs text-textMuted">
              An administrator may hold several. Their access is everything their roles grant,
              combined.
            </p>
            <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-control border border-line p-2">
              {roles.map((role) => {
                const checked = selectedRoleIds.includes(role.id);
                const disabled = !canAssignRoles || (!role.isActive && !checked);
                return (
                  <label
                    key={role.id}
                    className={`flex items-start gap-2.5 rounded-control px-2 py-1.5 ${
                      disabled ? "opacity-60" : "cursor-pointer hover:bg-surfaceMuted"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0 accent-accent"
                      checked={checked}
                      disabled={disabled}
                      onChange={(e) =>
                        setSelectedRoleIds((prev) =>
                          e.target.checked
                            ? [...prev, role.id]
                            : prev.filter((id) => id !== role.id),
                        )
                      }
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-textStrong">{role.name}</span>
                        {!role.isActive ? <StatePill tone="neutral" label="Inactive" /> : null}
                      </span>
                      <span className="block text-xs text-textMuted">
                        {role.description || `${role.permissionCount} permissions`}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Effective access */}
        <section>
          <h3 className="text-sm font-semibold text-textStrong">
            What they can do{" "}
            <span className="font-normal text-textMuted">
              ({administrator.effectivePermissions.length} permissions)
            </span>
          </h3>
          {sensitiveHeld.length > 0 ? (
            <p className="mt-1 text-xs text-warning-text">
              Includes {sensitiveHeld.length} sensitive permission
              {sensitiveHeld.length === 1 ? "" : "s"}:{" "}
              {sensitiveHeld.slice(0, 4).map((p) => p.label).join(", ")}
              {sensitiveHeld.length > 4 ? "…" : ""}
            </p>
          ) : null}

          <div className="mt-2 max-h-72 space-y-3 overflow-y-auto rounded-control border border-line p-3">
            {catalogue.map((module) => {
              const inModule = module.permissions.filter(
                (p) => held.has(p.code) || denied.has(p.code),
              );
              if (!inModule.length) return null;
              return (
                <div key={module.module}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-textMuted">
                    {module.label}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {inModule.map((p) => {
                      const sources = administrator.permissionSources[p.code] ?? [];
                      const isDenied = denied.has(p.code);
                      return (
                        <li
                          key={p.code}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-control px-2 py-1 text-sm hover:bg-surfaceMuted"
                        >
                          <span className="min-w-0">
                            <span
                              className={`block ${isDenied ? "text-textMuted line-through" : "text-textStrong"}`}
                            >
                              {p.label}
                              {p.isSensitive ? (
                                <span className="ml-1.5 text-[10px] font-semibold uppercase text-warning-text">
                                  sensitive
                                </span>
                              ) : null}
                            </span>
                            <span className="block text-xs text-textMuted">
                              {sources.length ? `via ${sources.join(", ")}` : p.code}
                            </span>
                          </span>
                          {canManagePermissions && !administrator.isSuperAdmin ? (
                            isDenied ? (
                              <Button
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () => clearOverride(token!, administrator.id, p.code),
                                    `Restored ${p.label}`,
                                  )
                                }
                              >
                                Undo deny
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () =>
                                      setOverride(
                                        token!,
                                        administrator.id,
                                        p.code,
                                        "deny",
                                        "Denied from the administrator screen",
                                      ),
                                    `Denied ${p.label}`,
                                  )
                                }
                              >
                                Deny
                              </Button>
                            )
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {!catalogue.length ? (
              <p className="text-sm text-textMuted">Loading the permission catalogue…</p>
            ) : null}
          </div>
        </section>

        {/* Grant an exception */}
        {canManagePermissions && !administrator.isSuperAdmin ? (
          <section>
            <h3 className="text-sm font-semibold text-textStrong">Grant one permission directly</h3>
            <p className="mt-0.5 text-xs text-textMuted">
              For the exception a role cannot express. You can only grant access you hold yourself.
            </p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <select
                className="w-full rounded-control border border-line bg-surface px-3 py-2 text-sm text-textStrong outline-none focus:border-accent sm:flex-1"
                value={overrideCode}
                onChange={(e) => setOverrideCode(e.target.value)}
              >
                <option value="">Choose a permission…</option>
                {catalogue.map((m) => (
                  <optgroup key={m.module} label={m.label}>
                    {m.permissions
                      .filter((p) => !held.has(p.code))
                      .map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.label}
                          {p.isSensitive ? " (sensitive)" : ""}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <Button
                disabled={!overrideCode || busy}
                onClick={() =>
                  void run(
                    () =>
                      setOverride(
                        token!,
                        administrator.id,
                        overrideCode,
                        "grant",
                        "Granted from the administrator screen",
                      ),
                    "Permission granted",
                  ).then(() => setOverrideCode(""))
                }
              >
                Grant
              </Button>
            </div>
          </section>
        ) : null}

        {!isSuperAdminViewer && administrator.isSuperAdmin ? (
          <p className="text-xs text-textMuted">
            Only a super admin can change another super admin&apos;s account.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

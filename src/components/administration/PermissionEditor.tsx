import { useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";

import type { PermissionModule } from "@/api/adminRbacApi";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";

type Props = {
  catalogue: PermissionModule[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  /** Codes the editor may not grant, because the person editing lacks them. */
  ungrantable?: Set<string>;
  disabled?: boolean;
};

/**
 * Picking permissions for a role.
 *
 * Grouped by module and labelled in plain words, never bare codes: a tick box
 * reading `vendors.approve` with no explanation is how someone grants more
 * than they meant to. The code is still shown, quietly, because it is what
 * appears in an audit row.
 *
 * Sensitive permissions are marked and never swept up by "select all" — that
 * control is a convenience for the ordinary ones, and quietly including the
 * ability to read Ghana Card numbers or move money would defeat the point of
 * separating them.
 */
export function PermissionEditor({
  catalogue,
  selected,
  onChange,
  ungrantable,
  disabled = false,
}: Props) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalogue;
    return catalogue
      .map((m) => ({
        ...m,
        permissions: m.permissions.filter(
          (p) =>
            p.label.toLowerCase().includes(q) ||
            p.code.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q) ||
            m.label.toLowerCase().includes(q),
        ),
      }))
      .filter((m) => m.permissions.length > 0);
  }, [catalogue, query]);

  const toggle = (code: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(code);
    else next.delete(code);
    onChange(next);
  };

  const setModule = (module: PermissionModule, on: boolean) => {
    const next = new Set(selected);
    for (const p of module.permissions) {
      if (ungrantable?.has(p.code)) continue;
      // "Select all" deliberately skips sensitive permissions. Clearing takes
      // everything, because removing access never needs protecting from.
      if (on && p.isSensitive) continue;
      if (on) next.add(p.code);
      else next.delete(p.code);
    }
    onChange(next);
  };

  const totalSelected = selected.size;
  const sensitiveSelected = catalogue
    .flatMap((m) => m.permissions)
    .filter((p) => p.isSensitive && selected.has(p.code)).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search permissions"
          aria-label="Search permissions"
          className="sm:w-64"
        />
        <p className="text-xs text-textMuted">
          {totalSelected} selected
          {sensitiveSelected > 0 ? (
            <span className="ml-1 font-medium text-warning-text">
             , {sensitiveSelected} sensitive
            </span>
          ) : null}
        </p>
      </div>

      <div className="space-y-4 rounded-control border border-line p-3 sm:max-h-[26rem] sm:overflow-y-auto">
        {filtered.map((module) => {
          const grantable = module.permissions.filter((p) => !ungrantable?.has(p.code));
          const allOrdinaryOn =
            grantable.filter((p) => !p.isSensitive).every((p) => selected.has(p.code)) &&
            grantable.some((p) => !p.isSensitive);

          return (
            <div key={module.module}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-textMuted">
                  {module.label}
                </p>
                {!disabled ? (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setModule(module, true)}
                      disabled={allOrdinaryOn}
                      className="rounded-control px-2 py-1 text-xs text-accent max-sm:min-h-10 max-sm:px-3 max-sm:text-[13px] transition hover:bg-accentSoft disabled:opacity-40"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => setModule(module, false)}
                      className="rounded-control px-2 py-1 text-xs text-textMuted max-sm:min-h-10 max-sm:px-3 max-sm:text-[13px] transition hover:bg-surfaceMuted"
                    >
                      Clear
                    </button>
                  </div>
                ) : null}
              </div>

              <ul className="mt-1.5 space-y-0.5">
                {module.permissions.map((p) => {
                  const blocked = ungrantable?.has(p.code) ?? false;
                  const checked = selected.has(p.code);
                  return (
                    <li key={p.code}>
                      <label
                        className={`flex items-start gap-2.5 rounded-control px-2 py-1.5 max-sm:py-2.5 ${
                          disabled || blocked
                            ? "opacity-55"
                            : "cursor-pointer hover:bg-surfaceMuted"
                        }`}
                        title={blocked ? "You do not hold this permission yourself." : undefined}
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5 size-4 shrink-0 accent-accent"
                          checked={checked}
                          disabled={disabled || blocked}
                          onChange={(e) => toggle(p.code, e.target.checked)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm text-textStrong">{p.label}</span>
                            {p.isSensitive ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-warning-text">
                                <ShieldAlert className="size-3" aria-hidden />
                                Sensitive
                              </span>
                            ) : null}
                          </span>
                          <span className="block text-xs text-textMuted">{p.description}</span>
                          <span className="block text-xs text-textSubtle">
                            {p.code}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        {!filtered.length ? (
          <p className="py-6 text-center text-sm text-textMuted">
            No permissions match &ldquo;{query}&rdquo;.
          </p>
        ) : null}
      </div>
    </div>
  );
}

import { CheckCircle2, ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { requestJson } from "@/api/client";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { formatDate } from "@/utils/format";

type Preview = {
  email: string;
  fullName: string;
  roleNames: string[];
  expiresAt: string;
  invitedByName: string | null;
};

const MIN_PASSWORD = 12;

const inputClass =
  "w-full rounded-control border border-line bg-surface px-3 py-2.5 text-sm text-textStrong outline-none focus:border-accent";

/**
 * Accepting an administrator invitation.
 *
 * Deliberately outside the signed-in shell: there is no account yet, so there
 * is nothing to be signed in to. The token in the link is the entire
 * authorisation.
 *
 * The screen shows what is being granted before asking for a password, because
 * "you have been made a Finance Manager" is information the person accepting
 * should have — and because an invitation that quietly carries more access
 * than expected is how privilege creeps.
 */
export function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";

  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) {
      setLoadError("This link is missing its invitation code.");
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    requestJson<{
      email: string;
      full_name: string;
      role_names: string[];
      expires_at: string;
      invited_by_name?: string | null;
    }>(`/admin-invitations/preview?token=${encodeURIComponent(token)}`)
      .then((r) => {
        if (cancelled) return;
        setPreview({
          email: r.email,
          fullName: r.full_name,
          roleNames: r.role_names ?? [],
          expiresAt: r.expires_at,
          invitedByName: r.invited_by_name ?? null,
        });
        setFullName(r.full_name);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "This invitation is not valid or has expired.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const passwordProblem =
    password.length > 0 && password.length < MIN_PASSWORD
      ? `Use at least ${MIN_PASSWORD} characters.`
      : confirm.length > 0 && password !== confirm
        ? "The two passwords do not match."
        : null;

  const canSubmit =
    !busy &&
    fullName.trim().length >= 2 &&
    password.length >= MIN_PASSWORD &&
    password === confirm;

  const submit = async () => {
    setBusy(true);
    setSubmitError(null);
    try {
      await requestJson<{ message: string }>("/admin-invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, full_name: fullName.trim() }),
      });
      setDone(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "We couldn't complete that. Try the link again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded-control bg-accentSoft text-sm font-bold text-accent">
            O
          </div>
          <div>
            <p className="text-sm font-semibold text-textStrong">odos admin</p>
            <p className="text-xs text-textMuted">Business operations</p>
          </div>
        </div>

        <div className="rounded-card border border-line bg-surface p-6 shadow-card">
          {isLoading ? (
            <div className="flex items-center gap-3 py-6 text-sm text-textMuted">
              <span
                className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent"
                role="status"
                aria-label="Checking your invitation"
              />
              Checking your invitation…
            </div>
          ) : done ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden />
              <div>
                <h1 className="text-lg font-semibold text-textStrong">You&apos;re all set</h1>
                <p className="mt-1 text-sm text-textMuted">
                  Your administrator account is ready. Sign in with{" "}
                  <span className="font-medium text-textStrong">{preview?.email}</span>.
                </p>
              </div>
              <Button className="w-full" onClick={() => navigate("/login")}>
                Go to sign in
              </Button>
            </div>
          ) : loadError ? (
            <div className="space-y-4 text-center">
              <TriangleAlert className="mx-auto size-10 text-warning-text" aria-hidden />
              <div>
                <h1 className="text-lg font-semibold text-textStrong">
                  This invitation can&apos;t be used
                </h1>
                <p className="mt-1 text-sm text-textMuted">{loadError}</p>
                <p className="mt-3 text-sm text-textMuted">
                  Invitations expire, and each one works only once. Ask whoever invited you to
                  send a new link.
                </p>
              </div>
              <Link
                to="/login"
                className="inline-block text-sm font-medium text-accent hover:underline"
              >
                Back to sign in
              </Link>
            </div>
          ) : preview ? (
            <>
              <h1 className="text-lg font-semibold text-textStrong">
                Join ODOS as an administrator
              </h1>
              <p className="mt-1 text-sm text-textMuted">
                {preview.invitedByName
                  ? `${preview.invitedByName} invited you.`
                  : "You have been invited."}{" "}
                Choose a password to finish setting up {preview.email}.
              </p>

              <div className="mt-4 rounded-control border border-line bg-surfaceMuted p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-textMuted">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  What you&apos;ll be able to do
                </p>
                {preview.roleNames.length ? (
                  <ul className="mt-1.5 space-y-0.5">
                    {preview.roleNames.map((name) => (
                      <li key={name} className="text-sm text-textStrong">
                        {name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm text-textMuted">
                    No areas yet — whoever invited you will assign them after you sign in.
                  </p>
                )}
                <p className="mt-2 text-xs text-textMuted">
                  This link expires {formatDate(preview.expiresAt)}.
                </p>
              </div>

              <form
                className="mt-5 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (canSubmit) void submit();
                }}
              >
                <FormField label="Your name" required htmlFor="accept-name">
                  <input
                    id="accept-name"
                    className={inputClass}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    maxLength={160}
                    autoComplete="name"
                  />
                </FormField>

                <FormField
                  label="Password"
                  required
                  htmlFor="accept-password"
                  helper={`At least ${MIN_PASSWORD} characters.`}
                >
                  <input
                    id="accept-password"
                    type="password"
                    className={inputClass}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    maxLength={128}
                    autoComplete="new-password"
                  />
                </FormField>

                <FormField
                  label="Confirm password"
                  required
                  htmlFor="accept-confirm"
                  error={passwordProblem ?? undefined}
                >
                  <input
                    id="accept-confirm"
                    type="password"
                    className={inputClass}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    maxLength={128}
                    autoComplete="new-password"
                  />
                </FormField>

                {submitError ? (
                  <p className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm text-danger-text">
                    {submitError}
                  </p>
                ) : null}

                <Button type="submit" className="w-full" isLoading={busy} disabled={!canSubmit}>
                  Create my account
                </Button>
              </form>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

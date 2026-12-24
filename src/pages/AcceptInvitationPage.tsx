import { CheckCircle2, ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { requestJson } from "@/api/client";
import { AuthShell } from "@/components/auth/AuthShell";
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

/**
 * Mirrors `app/core/password_policy.py` in the backend, which is the authority.
 *
 * Under PASSPHRASE_LENGTH a password must carry all four character classes; at
 * or above it, length alone qualifies. Keep in step with the backend, the
 * website's `libs/password.ts` and the app's `constants/password.ts`.
 */
const MIN_PASSWORD = 8;
const PASSPHRASE_LENGTH = 12;

/** Why this password is unacceptable, or null when it is fine. */
function passwordRuleProblem(value: string): string | null {
  if (!value) return null;
  if (value.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (value.length >= PASSPHRASE_LENGTH) return null;
  const missing: string[] = [];
  if (!/[a-z]/.test(value)) missing.push("a lower-case letter");
  if (!/[A-Z]/.test(value)) missing.push("a capital letter");
  if (!/[0-9]/.test(value)) missing.push("a number");
  if (!/[^a-zA-Z0-9]/.test(value)) missing.push("a symbol");
  if (missing.length > 0) {
    const list =
      missing.length === 1
        ? missing[0]
        : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
    return `Add ${list}, or use ${PASSPHRASE_LENGTH} characters or more.`;
  }
  if (new Set(value).size < 5) {
    return `Repeating a few characters is not enough. Try ${PASSPHRASE_LENGTH} characters or more.`;
  }
  return null;
}

const inputClass =
  "app-input h-11";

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
    password.length > 0 && passwordRuleProblem(password)
      ? passwordRuleProblem(password)
      : confirm.length > 0 && password !== confirm
        ? "The two passwords do not match."
        : null;

  const canSubmit =
    !busy &&
    fullName.trim().length >= 2 &&
    passwordRuleProblem(password) === null &&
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
    <AuthShell
      showcase={{
        title: "",
        description: loadError
          ? ""
          : done
            ? "You're in. Sign in with the email and password you just set."
            : "You've been invited to help run the ODOS marketplace. Set a password to finish.",
      }}
    >
      <div>
        <div>
          {isLoading ? (
            <div className="flex items-center gap-2.5 py-6 text-[13.5px] text-textMuted">
              <span
                className="size-4 animate-spin rounded-full border-2 border-lineStrong border-t-ink2"
                role="status"
                aria-label="Checking your invitation"
              />
              Checking your invitation…
            </div>
          ) : done ? (
            <div className="space-y-5">
              <div>
                <h1 className="flex items-center gap-2.5 font-display text-[30px] font-semibold leading-9 text-ink">
                  <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden />
                  Your account is ready
                </h1>
                <p className="mt-1.5 text-[15px] text-textMuted">
                  Your administrator account is ready. Sign in with{" "}
                  <span className="font-medium text-ink">{preview?.email}</span>.
                </p>
              </div>
              <Button className="!h-11 w-full text-[15px]" onClick={() => navigate("/login")}>
                Go to sign in
              </Button>
            </div>
          ) : loadError ? (
            <div className="space-y-5">
              <div>
                <TriangleAlert className="mb-3 size-5 text-warning-text" aria-hidden />
                <h1 className="font-display text-[26px] font-semibold leading-8 text-ink">
                  This invitation can&apos;t be used
                </h1>
                <p className="mt-1.5 text-[15px] text-textMuted">{loadError}</p>
                <p className="mt-3 text-[14px] text-textMuted">
                  Invitations expire, and each one works only once. Ask whoever invited you to
                  send a new link.
                </p>
              </div>
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:text-accentHover hover:underline sm:min-h-0"
              >
                Back to sign in
              </Link>
            </div>
          ) : preview ? (
            <>
              <h1 className="font-display text-[30px] font-semibold leading-9 text-ink">
                Join ODOS as an administrator
              </h1>
              <p className="mt-1.5 text-[15px] text-textMuted">
                {preview.invitedByName
                  ? `${preview.invitedByName} invited you.`
                  : "You have been invited."}{" "}
                Choose a password to finish setting up {preview.email}.
              </p>

              <div className="mt-5 border-y border-line py-3">
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
                  <ShieldCheck className="size-4 text-textMuted" aria-hidden />
                  What you&apos;ll be able to do
                </p>
                {preview.roleNames.length ? (
                  <ul className="mt-1.5 space-y-0.5">
                    {preview.roleNames.map((name) => (
                      <li key={name} className="text-sm text-ink2">
                        {name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm text-textMuted">
                    No areas yet. Whoever invited you will assign them after you sign in.
                  </p>
                )}
                <p className="mt-2 text-[12.5px] text-textMuted">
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
                  helper={`At least ${MIN_PASSWORD} characters. Under ${PASSPHRASE_LENGTH}, include a capital, a number and a symbol.`}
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
                  <p
                    role="alert"
                    className="rounded-control border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[13.5px] text-danger-text"
                  >
                    {submitError}
                  </p>
                ) : null}

                <Button type="submit" className="!h-11 w-full text-[15px]" isLoading={busy} disabled={!canSubmit}>
                  Create my account
                </Button>
              </form>
            </>
          ) : null}
        </div>
      </div>
    </AuthShell>
  );
}

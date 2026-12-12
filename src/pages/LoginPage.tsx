import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { getAdminBootstrapStatus } from "@/api/adminAuthApi";
import { AuthShell } from "@/components/auth/AuthShell";
import { useAdminAuth } from "@/hooks/useAdminAuth";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { adminUser, login, isSigningIn } = useAdminAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [persist, setPersist] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bootstrapEnabled, setBootstrapEnabled] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const status = await getAdminBootstrapStatus();
        setBootstrapEnabled(status.bootstrapEnabled);
      } catch {
        // The form works without this; it only decides whether to offer the
        // first-install link.
      }
    })();
  }, []);

  useEffect(() => {
    if (adminUser) {
      const nextPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      navigate(nextPath ?? "/dashboard", { replace: true });
    }
  }, [adminUser, location.state, navigate]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await login({ email, password, persist });
      navigate("/dashboard", { replace: true });
    } catch (submitError) {
      // The error belongs on the form, beside the fields that caused it. A
      // toast for a failed sign-in disappears while you are still reading it.
      setError(
        submitError instanceof Error ? submitError.message : "Unable to sign in right now.",
      );
    }
  }

  return (
    <AuthShell
      footer={
        bootstrapEnabled ? (
          <p>
            First install?{" "}
            <Link to="/setup-admin" className="text-accent hover:underline">
              Create the super admin account
            </Link>
          </p>
        ) : (
          <p>
            New admins are invited by a super admin. Every sign-in is recorded in the audit log.
          </p>
        )
      }
    >
      <h1 className="text-h1 font-semibold text-textStrong">Sign in</h1>
      <p className="mt-1.5 text-body text-textMuted">
        For ODOS staff only. Use your work email.
      </p>

      <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="login-email" className="block text-label font-medium text-textStrong">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            autoFocus
            required
            aria-invalid={error ? true : undefined}
            className="mt-1.5 h-10 w-full rounded-control border border-line bg-surface px-3 text-body text-textStrong outline-none transition placeholder:text-textSubtle focus:border-textSubtle"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-label font-medium text-textStrong"
            >
              Password
            </label>
            <span className="text-label text-textMuted">Ask a super admin to reset it</span>
          </div>
          <div className="relative mt-1.5">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
              aria-invalid={error ? true : undefined}
              className="h-10 w-full rounded-control border border-line bg-surface pl-3 pr-14 text-body text-textStrong outline-none transition placeholder:text-textSubtle focus:border-textSubtle"
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-label text-textMuted transition hover:text-textStrong"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-body text-ink2">
          <input
            type="checkbox"
            checked={persist}
            onChange={(event) => setPersist(event.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-accent"
          />
          {/* No duration promised: the token's lifetime is the server's to
              set and the admin login response does not report it. */}
          <span>Keep me signed in on this device</span>
        </label>

        {error ? (
          <p role="alert" className="text-body text-danger-text">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isSigningIn}
          className="flex h-10 w-full items-center justify-center rounded-control bg-accent text-body font-medium text-accentForeground transition hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSigningIn ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}

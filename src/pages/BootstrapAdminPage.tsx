import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { getAdminBootstrapStatus } from "@/api/adminAuthApi";
import { AuthPasswordInput } from "@/components/auth/AuthPasswordInput";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { LoadingState } from "@/components/ui/LoadingState";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";

export function BootstrapAdminPage() {
  const navigate = useNavigate();
  const { adminUser, bootstrapSignup, isSigningUp } = useAdminAuth();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChecking, setIsChecking] = useState(true);
  const [bootstrapEnabled, setBootstrapEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (adminUser) {
      navigate("/dashboard", { replace: true });
    }
  }, [adminUser, navigate]);

  useEffect(() => {
    const loadStatus = async () => {
      setIsChecking(true);
      setError(null);
      try {
        const status = await getAdminBootstrapStatus();
        setBootstrapEnabled(status.bootstrapEnabled);
      } catch (statusError) {
        setError(
          statusError instanceof Error
            ? statusError.message
            : "Unable to confirm admin bootstrap availability.",
        );
      } finally {
        setIsChecking(false);
      }
    };

    void loadStatus();
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      await bootstrapSignup({ fullName, email, password, phoneNumber });
      showToast({
        title: "Super admin created",
        description: "You can now invite staff and assign permission bands in Settings.",
        tone: "success",
      });
      navigate("/dashboard", { replace: true });
    } catch (submitError) {
      const message =
        submitError instanceof Error ? submitError.message : "Unable to create the admin account.";
      setError(message);
      showToast({
        title: "Couldn't create the super admin",
        description: message,
        tone: "error",
      });
    }
  }

  if (isChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <LoadingState label="Checking whether setup is open…" />
      </div>
    );
  }

  if (!bootstrapEnabled) {
    return (
      <AuthShell
        brandLinkTo="/login"
        showcase={{
          tagline: "",
          title: "",
          description:
            "One-time setup. The first account becomes the super admin and can invite everyone else.",
        }}
        footer={
          <Link to="/login" className="font-medium text-accent underline-offset-4 hover:text-accentHover hover:underline">
            Back to sign in
          </Link>
        }
      >
        <div>
          <h1 className="font-display text-[30px] font-semibold leading-9 text-ink">Setup is closed</h1>
          {error ? (
            <InlineAlert tone="danger" className="mt-4">
              Couldn't reach the backend to check: {error}
            </InlineAlert>
          ) : (
            <p className="mt-2 text-[15px] leading-relaxed text-textMuted">
              A super admin already exists. Ask them to invite you from Administration, Administrators.
            </p>
          )}
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      brandLinkTo="/login"
      showcase={{
        tagline: "",
        title: "",
        description:
          "One-time setup. The first account becomes the super admin and can invite everyone else.",
      }}
      footer={
        <p>
          Already have access?{" "}
          <Link to="/login" className="font-medium text-accent underline-offset-4 hover:text-accentHover hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <div className="mb-7">
        <h1 className="font-display text-[30px] font-semibold leading-9 text-ink">Create the super admin</h1>
        <p className="mt-1.5 text-[15px] leading-relaxed text-textMuted">
          This account can invite finance, support and operations staff afterwards.
        </p>
      </div>

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="bootstrap-name" className="mb-1.5 block text-[13.5px] font-medium text-ink">
            Full name
          </label>
          <input
            id="bootstrap-name"
            className="app-input auth-input-muted"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Platform owner"
            autoComplete="name"
            required
          />
        </div>
        <div>
          <label htmlFor="bootstrap-email" className="mb-1.5 block text-[13.5px] font-medium text-ink">
            Email
          </label>
          <input
            id="bootstrap-email"
            type="email"
            className="app-input auth-input-muted"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="owner@odos.app"
            autoComplete="email"
            required
          />
        </div>
        <div>
          <label htmlFor="bootstrap-phone" className="mb-1.5 block text-[13.5px] font-medium text-ink">
            Phone <span className="font-normal text-textMuted">(optional)</span>
          </label>
          <input
            id="bootstrap-phone"
            className="app-input auth-input-muted"
            value={phoneNumber}
            onChange={(event) => setPhoneNumber(event.target.value)}
            placeholder="+233..."
            autoComplete="tel"
          />
        </div>
        <div>
          <label htmlFor="bootstrap-password" className="mb-1.5 block text-[13.5px] font-medium text-ink">
            Password
          </label>
          <AuthPasswordInput
            id="bootstrap-password"
            value={password}
            onChange={setPassword}
            placeholder="Minimum 8 characters"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>
        <div>
          <label
            htmlFor="bootstrap-confirm"
            className="mb-1.5 block text-[13.5px] font-medium text-ink"
          >
            Confirm password
          </label>
          <AuthPasswordInput
            id="bootstrap-confirm"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Repeat password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>

        {error ? (
          <InlineAlert tone="danger">{error}</InlineAlert>
        ) : null}

        <Button
          type="submit"
          className="mt-2 h-11 w-full text-[15px]"
          isLoading={isSigningUp}
          disabled={
            !fullName.trim() ||
            !email.trim() ||
            password.length < 8 ||
            confirmPassword.length < 8
          }
        >
          Create super admin
        </Button>
      </form>
    </AuthShell>
  );
}

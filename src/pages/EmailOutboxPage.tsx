import { Copy, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { getEmailOutbox, type OutboxEmail } from "@/api/emailOutboxApi";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SearchInput } from "@/components/ui/SearchInput";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { formatDateTime } from "@/utils/format";

/**
 * Staging has no mail delivery, so the API keeps every email here instead:
 * sign-up codes, password resets, vendor notices. Testers read their code
 * from this page. Production has no outbox, and the nav hides the page there.
 */
export function EmailOutboxPage() {
  const { token } = useAdminAuth();
  const [query, setQuery] = useState("");
  const [emails, setEmails] = useState<OutboxEmail[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      setEmails((await getEmailOutbox(token, query)).items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The outbox could not be loaded.");
    } finally {
      setIsLoading(false);
    }
  }, [token, query]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      // Clipboard can be blocked; the code is on screen to read anyway.
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Email outbox"
        description="Staging doesn't send email or texts. Every message it would have sent lands here, newest first, so testers can read sign-up, reset and phone codes."
        actions={
          <Button variant="secondary" leftIcon={<RefreshCw className="size-4" aria-hidden />} onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      <SearchInput
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Filter by email or phone number"
        aria-label="Filter by email or phone number"
      />

      {error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : isLoading && emails.length === 0 ? (
        <LoadingState label="Loading emails…" />
      ) : emails.length === 0 ? (
        <EmptyState
          title={query ? "No emails to that address" : "No emails yet"}
          description="Sign up, reset a password or ask for a phone code, and the message appears here."
        />
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {emails.map((email) => (
            <li key={email.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{email.subject}</p>
                  <p className="truncate text-sm text-textMuted">
                    To {email.to_name ? `${email.to_name} <${email.to_email}>` : email.to_email} ·{" "}
                    {formatDateTime(email.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {email.code && (
                    <button
                      type="button"
                      onClick={() => void copyCode(email.code!)}
                      className="inline-flex items-center gap-2 rounded-md border border-line px-3 py-1.5 font-mono text-lg tracking-[0.2em] text-ink hover:border-accent"
                      aria-label={`Copy code ${email.code}`}
                    >
                      {email.code}
                      <Copy className="size-4 text-textMuted" aria-hidden />
                    </button>
                  )}
                  <Button variant="ghost" onClick={() => setOpen(open === email.id ? null : email.id)}>
                    {open === email.id ? "Hide email" : "Show email"}
                  </Button>
                </div>
              </div>
              {copied === email.code && email.code && <p className="mt-1 text-xs text-success">Code copied</p>}
              {open === email.id && (
                <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-surfaceMuted p-3 text-sm text-ink">
                  {email.text}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

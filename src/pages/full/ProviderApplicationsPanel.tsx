import { BadgeCheck, MapPin, ShieldAlert, Wrench } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  type ApplicationDecision,
  decideProviderApplication,
  getProviderApplications,
  getServiceCategories,
  type ProviderApplication,
  type ProviderVerification,
  type ServiceCategory,
} from "@/api/adminServicesApi";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";

const VERIFICATION_LABEL: Record<ProviderVerification, string> = {
  pending: "Waiting on us",
  changes_requested: "Waiting on them",
  verified: "Approved",
  unverified: "Not approved",
};

const LOCATION_LABEL: Record<string, string> = {
  customer: "Travels to customer",
  provider: "Customer visits them",
  remote: "Online",
};

/**
 * The provider review queue.
 *
 * Reviewing a provider is a different job from reviewing a listing: here an
 * administrator is deciding whether to vouch for a person's trade, which is
 * why the whole application is readable in one place rather than summarised
 * into a row with an approve button.
 *
 * Three answers, not two. Most applications that are not ready are not bad
 * ones — the certificate is a photograph of a photograph, the portfolio is
 * three stock images — and refusing those costs the vendor their standing
 * while they retake one picture. "Ask for more" keeps the application open.
 *
 * A refusal and a request both demand a reason, and it goes back to the vendor
 * on their services page. Without one the only possible next move is to apply
 * again, identically.
 */
export function ProviderApplicationsPanel({ onDecided }: { onDecided?: () => void }) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  // Reading an application is open to the services desk; deciding needs
  // services.approve_providers or vendors.approve (SEC-001).
  const decisionDenied = useAdminPermissions().deniedReason("servicesVerifyProviders");

  const [verification, setVerification] = useState<ProviderVerification>("pending");
  const [rows, setRows] = useState<ProviderApplication[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviewing, setReviewing] = useState<ProviderApplication | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      setRows(await getProviderApplications(token, verification));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We couldn't load the applications.");
    } finally {
      setIsLoading(false);
    }
  }, [token, verification]);

  useEffect(() => {
    void load();
  }, [load]);

  // Trades arrive as ids; an administrator needs the names to judge them.
  useEffect(() => {
    if (!token) return;
    void getServiceCategories(token)
      .then(setCategories)
      .catch(() => setCategories([]));
  }, [token]);

  const tradeNames = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c.title]));
    return (ids: string[]) => ids.map((id) => byId.get(id) ?? id);
  }, [categories]);

  const decide = async (decision: ApplicationDecision) => {
    if (!token || !reviewing) return;
    if (decision !== "approve" && !reason.trim()) {
      showToast({
        title: "Say why",
        description:
          decision === "reject"
            ? "A refusal needs a reason the provider can act on."
            : "Say what the vendor still needs to provide.",
        tone: "error",
      });
      return;
    }
    setSaving(true);
    try {
      await decideProviderApplication(
        token,
        reviewing.storeId,
        decision,
        decision === "approve" ? null : reason,
      );
      showToast({
        title:
          decision === "approve"
            ? "Provider approved"
            : decision === "request_changes"
              ? "Sent back for more"
              : "Application turned down",
        description:
          decision === "approve"
            ? `${reviewing.storeName} can now submit listings for review.`
            : decision === "request_changes"
              ? `${reviewing.storeName} has been asked for more and can resubmit.`
              : `${reviewing.storeName} has been told what to fix.`,
        tone: "success",
      });
      setReviewing(null);
      setReason("");
      onDecided?.();
      await load();
    } catch (caught) {
      showToast({
        title: "That didn't save",
        description: caught instanceof Error ? caught.message : "Try again.",
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: "store",
      header: "Provider",
      render: (row: ProviderApplication) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-textStrong">{row.storeName}</p>
          <p className="truncate text-xs text-textMuted">{row.headline ?? "No description given"}</p>
        </div>
      ),
    },
    {
      key: "trades",
      header: "Trades",
      render: (row: ProviderApplication) => {
        const names = tradeNames(row.categoryIds);
        if (names.length === 0) return <span className="text-xs text-textMuted">—</span>;
        return (
          <span className="text-xs text-textStrong">
            {names.slice(0, 2).join(", ")}
            {names.length > 2 ? ` +${names.length - 2}` : ""}
          </span>
        );
      },
    },
    {
      key: "experience",
      header: "Years",
      render: (row: ProviderApplication) => (
        <span className="text-xs tabular-nums text-textStrong">
          {row.yearsExperience ?? "—"}
        </span>
      ),
    },
    {
      key: "applied",
      header: "Applied",
      render: (row: ProviderApplication) =>
        row.appliedAt ? (
          <span className="text-xs text-textStrong">{formatDate(row.appliedAt)}</span>
        ) : (
          // Switched on before applications existed: nothing was ever asked,
          // so there is nothing here to approve.
          <span className="text-xs text-textMuted">Never applied</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (row: ProviderApplication) => (
        <StatePill
          tone={
            row.verification === "verified"
              ? "success"
              : row.verification === "pending" || row.verification === "changes_requested"
                ? "warning"
                : "neutral"
          }
          label={VERIFICATION_LABEL[row.verification]}
        />
      ),
    },
    {
      key: "action",
      header: "",
      render: (row: ProviderApplication) => (
        <Button
          variant="ghost"
          onClick={() => {
            setReviewing(row);
            setReason("");
          }}
          disabled={!row.appliedAt}
          title={row.appliedAt ? undefined : "This shop has not applied yet"}
        >
          Review
        </Button>
      ),
    },
  ];

  return (
    <>
      <FilterSelect
        value={verification}
        onChange={(event) => setVerification(event.target.value as ProviderVerification)}
        aria-label="Filter provider applications"
        options={[
          { value: "pending", label: "Waiting on a decision" },
          { value: "changes_requested", label: "Waiting on the vendor" },
          { value: "verified", label: "Approved" },
          { value: "unverified", label: "Not approved" },
        ]}
      />

      <DirectorySection
        cardTitle="Service providers"
        count={rows.length}
        listSummary={
          verification === "pending"
            ? "Oldest application first. Approving lets a provider submit listings for review."
            : undefined
        }
        columns={columns}
        data={rows}
        keyExtractor={(row) => row.storeId}
        isLoading={isLoading}
        error={error}
        onRetry={() => void load()}
        emptyTitle={verification === "pending" ? "Nobody is waiting" : "Nothing here"}
        emptyDescription={
          verification === "pending"
            ? "Applications appear here when a vendor asks to offer services."
            : undefined
        }
      />

      <Modal
        open={reviewing !== null}
        onClose={() => setReviewing(null)}
        title={reviewing ? reviewing.storeName : "Review application"}
        description="Approving lets this provider submit listings for review. Each listing is still checked separately."
        footer={
          decisionDenied ? (
            <>
              <p className="mr-auto text-[13px] text-textMuted">{decisionDenied}</p>
              <Button variant="ghost" onClick={() => setReviewing(null)}>
                Close
              </Button>
            </>
          ) : (
          <>
            <Button variant="ghost" onClick={() => setReviewing(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="ghost" onClick={() => void decide("reject")} disabled={saving}>
              {saving ? "Saving…" : "Turn down"}
            </Button>
            {/* The middle answer, and usually the right one. Keeps the
                application open so the vendor is correcting a photograph
                rather than re-earning their standing. */}
            <Button variant="ghost" onClick={() => void decide("request_changes")} disabled={saving}>
              {saving ? "Saving…" : "Ask for more"}
            </Button>
            <Button onClick={() => void decide("approve")} disabled={saving}>
              {saving ? "Saving…" : "Approve"}
            </Button>
          </>
          )
        }
      >
        {reviewing && (
          <div className="space-y-4">
            <div>
              <p className="text-[13px] font-medium text-textStrong">
                <Wrench className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
                {reviewing.headline ?? "No description given"}
              </p>
              {reviewing.bio && <p className="mt-1 text-[13px] text-textMuted">{reviewing.bio}</p>}
            </div>

            <dl className="grid grid-cols-2 gap-3 text-[13px]">
              <div>
                <dt className="text-textMuted">Trades</dt>
                <dd className="text-textStrong">{tradeNames(reviewing.categoryIds).join(", ") || "—"}</dd>
              </div>
              <div>
                <dt className="text-textMuted">Years in the trade</dt>
                <dd className="text-textStrong">{reviewing.yearsExperience ?? "Not given"}</dd>
              </div>
              <div>
                <dt className="text-textMuted">
                  <MapPin className="mr-1 inline size-3 align-[-1px]" aria-hidden />
                  Areas covered
                </dt>
                <dd className="text-textStrong">{reviewing.serviceAreas.join(", ") || "Not given"}</dd>
              </div>
              <div>
                <dt className="text-textMuted">Where they work</dt>
                <dd className="text-textStrong">
                  {reviewing.locationModes.map((m) => LOCATION_LABEL[m] ?? m).join(", ") || "Not given"}
                </dd>
              </div>
            </dl>

            <div>
              <p className="text-[13px] text-textMuted">
                <BadgeCheck className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
                Certificates
              </p>
              <p className="text-[13px] text-textStrong">
                {reviewing.credentials.length > 0 ? reviewing.credentials.join(", ") : "None given"}
              </p>
            </div>

            {reviewing.portfolioUrls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {reviewing.portfolioUrls.slice(0, 6).map((url) => (
                  <img
                    key={url}
                    src={url}
                    alt=""
                    className="size-16 rounded-lg border border-border object-cover"
                  />
                ))}
              </div>
            )}

            {reviewing.changesRequested && (
              <div className="rounded-lg border border-border bg-surfaceMuted p-3">
                <p className="text-xs font-medium text-textStrong">Already asked for</p>
                <p className="mt-1 whitespace-pre-line text-[13px] text-textMuted">
                  {reviewing.changesRequested}
                </p>
              </div>
            )}

            {!decisionDenied && (
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-textStrong">
                What do they still need to do?
              </span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                maxLength={1000}
                placeholder="The portfolio photos don't show electrical work. Send three photos of jobs you've finished."
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13px] text-textStrong outline-none focus:border-textStrong"
              />
              <span className="mt-1 flex items-start gap-1.5 text-xs text-textMuted">
                <ShieldAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                Shown to the vendor. Required to turn down or ask for more; not needed to approve.
              </span>
            </label>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

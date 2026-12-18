import { BadgeCheck, MapPin, ShieldAlert, Wrench } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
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
import { useToast } from "@/hooks/useToast";
import { formatDate } from "@/utils/format";

const VERIFICATION_LABEL: Record<ProviderVerification, string> = {
  pending: "Waiting",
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
 * A refusal demands a reason, and that reason goes back to the vendor on
 * their services page. Without one the only possible next move is to apply
 * again, identically.
 */
export function ProviderApplicationsPanel() {
  const { token } = useAdminAuth();
  const { showToast } = useToast();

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

  const decide = async (approved: boolean) => {
    if (!token || !reviewing) return;
    if (!approved && !reason.trim()) {
      showToast({
        title: "Say why",
        description: "A refusal needs a reason the provider can act on.",
        tone: "error",
      });
      return;
    }
    setSaving(true);
    try {
      await decideProviderApplication(token, reviewing.storeId, approved, approved ? null : reason);
      showToast({
        title: approved ? "Provider approved" : "Application turned down",
        description: approved
          ? `${reviewing.storeName} can now submit listings for review.`
          : `${reviewing.storeName} has been told what to fix.`,
        tone: "success",
      });
      setReviewing(null);
      setReason("");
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
              : row.verification === "pending"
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
          <>
            <Button variant="ghost" onClick={() => setReviewing(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="ghost" onClick={() => void decide(false)} disabled={saving}>
              {saving ? "Saving…" : "Turn down"}
            </Button>
            <Button onClick={() => void decide(true)} disabled={saving}>
              {saving ? "Saving…" : "Approve"}
            </Button>
          </>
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
                {reviewing.credentials.length > 0 ? reviewing.credentials.join(" · ") : "None given"}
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

            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-textStrong">
                If you&apos;re turning them down, say why
              </span>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={3}
                maxLength={500}
                placeholder="The portfolio photos don't show electrical work. Send three photos of jobs you've finished."
                className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-[13px] text-textStrong outline-none focus:border-textStrong"
              />
              <span className="mt-1 flex items-start gap-1.5 text-xs text-textMuted">
                <ShieldAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
                This is shown to the vendor so they know what to fix. Not needed to approve.
              </span>
            </label>
          </div>
        )}
      </Modal>
    </>
  );
}

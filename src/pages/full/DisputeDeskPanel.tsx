import { FileText, Scale, ShieldCheck, Store, User } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import {
  addDisputeNote,
  DISPUTE_OUTCOME_SOUGHT_LABELS,
  DISPUTE_REASON_LABELS,
  type DisputeEvidence,
  type DisputeOutcome,
  type DisputeStatus,
  getServiceDisputes,
  resolveBookingDispute,
  type ServiceDispute,
} from "@/api/adminServicesApi";
import { DirectorySection } from "@/components/directory/DirectorySection";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { FilterSelect } from "@/components/ui/FilterSelect";
import { Modal } from "@/components/ui/Modal";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useToast } from "@/hooks/useToast";
import { formatCurrency, formatDate } from "@/utils/format";

const STATUS_LABEL: Record<DisputeStatus, string> = {
  open: "Open",
  resolved: "Settled",
  withdrawn: "Withdrawn",
};

/** Whose file this is, labelled for a reader who is neither party. */
const EVIDENCE_OWNER: Record<DisputeEvidence["actorRole"], string> = {
  customer: "Customer",
  provider: "Provider",
  admin: "ODOS",
};

function EvidenceGrid({ evidence }: { evidence: DisputeEvidence[] }) {
  if (evidence.length === 0) {
    return <p className="text-[13px] text-textMuted">Nothing filed.</p>;
  }

  return (
    <ul className="grid grid-cols-4 gap-2">
      {evidence.map((item) => (
        <li key={item.id} className="overflow-hidden rounded-lg border border-border">
          <a href={item.fileUrl} target="_blank" rel="noopener noreferrer" className="block">
            {item.fileKind === "image" ? (
              <img
                src={item.fileUrl}
                alt={item.caption ?? "Evidence"}
                className="aspect-square w-full object-cover"
              />
            ) : (
              <div className="grid aspect-square place-items-center bg-surfaceMuted p-2 text-center">
                <div>
                  <FileText className="mx-auto size-5 text-textMuted" aria-hidden />
                  <p className="mt-1 line-clamp-2 break-all text-xs text-textMuted">
                    {item.fileName ?? "Document"}
                  </p>
                </div>
              </div>
            )}
          </a>
          <p className="truncate px-1.5 py-1 text-xs text-textMuted">
            {EVIDENCE_OWNER[item.actorRole]}
            {item.caption ? `, ${item.caption}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * The dispute desk.
 *
 * Settling one of these is deciding where real money goes, and until now an
 * administrator did it from a booking status and a free-text note — there was
 * no complaint to read, no reply from the provider, and no evidence from
 * either side.
 *
 * So the whole case is readable in one place: what the customer says, what the
 * provider says back, every file filed, and the amount actually held. The
 * figure matters most. It is what the resolution moves, it is derived from the
 * escrow rather than the booking total, and an administrator working it out
 * from four other screens is how the wrong amount gets refunded.
 *
 * Settling still goes through the existing escrow path, so the ledger entry
 * for an admin release is identical to a customer confirmation — only the
 * recorded reason differs.
 */
export function DisputeDeskPanel() {
  const { token } = useAdminAuth();
  // Reading the desk needs services.resolve_disputes or finance.view_dashboard;
  // settling or adding a note moves held money and needs
  // services.resolve_disputes or finance.approve_refunds (SEC-001). Treasury can
  // read a case but not decide it.
  const settleDenied = useAdminPermissions().deniedReason("servicesSettleDisputes");
  const { showToast } = useToast();

  const [status, setStatus] = useState<DisputeStatus>("open");
  const [rows, setRows] = useState<ServiceDispute[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reading, setReading] = useState<ServiceDispute | null>(null);
  const [outcome, setOutcome] = useState<DisputeOutcome>("completed");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    try {
      setRows(await getServiceDisputes(token, status));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "We couldn't load the disputes.");
    } finally {
      setIsLoading(false);
    }
  }, [token, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const settle = async () => {
    if (!token || !reading) return;
    if (!note.trim()) {
      showToast({
        title: "Say why",
        description: "The note is the audit trail for a decision that moves money.",
        tone: "error",
      });
      return;
    }
    setSaving(true);
    try {
      await resolveBookingDispute(token, reading.bookingId, {
        outcome,
        note: note.trim(),
      });
      showToast({
        title: "Dispute settled",
        description:
          outcome === "completed"
            ? `${formatCurrency(reading.amountHeld)} released to the provider.`
            : `${formatCurrency(reading.amountHeld)} held for refund.`,
        tone: "success",
      });
      setReading(null);
      setNote("");
      await load();
    } catch (caught) {
      showToast({
        title: "That didn't settle",
        description: caught instanceof Error ? caught.message : "Try again.",
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const saveNote = async () => {
    if (!token || !reading || !note.trim()) return;
    setSaving(true);
    try {
      const updated = await addDisputeNote(token, reading.id, note.trim());
      setReading(updated);
      setNote("");
      showToast({ title: "Note recorded", tone: "success" });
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
      key: "case",
      header: "Case",
      render: (row: ServiceDispute) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-textStrong">{row.reference}</p>
          <p className="truncate text-xs text-textMuted">
            {row.bookingNumber ?? "—"}, {row.serviceTitle ?? "Service removed"}
          </p>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Problem",
      render: (row: ServiceDispute) => (
        <span className="text-xs text-textStrong">
          {DISPUTE_REASON_LABELS[row.reasonCode] ?? row.reasonCode}
        </span>
      ),
    },
    {
      key: "parties",
      header: "Between",
      render: (row: ServiceDispute) => (
        <div className="min-w-0 text-xs">
          <p className="truncate text-textStrong">{row.customerName ?? "Customer"}</p>
          <p className="truncate text-textMuted">{row.storeName ?? "Provider"}</p>
        </div>
      ),
    },
    {
      key: "held",
      header: "Held",
      render: (row: ServiceDispute) => (
        <span className="text-xs font-medium tabular-nums text-textStrong">
          {formatCurrency(row.amountHeld)}
        </span>
      ),
    },
    {
      key: "answered",
      header: "Answered",
      render: (row: ServiceDispute) =>
        row.respondentStatement ? (
          <span className="text-xs text-textStrong">Yes</span>
        ) : (
          // One-sided cases are the ones most likely to be settled wrongly.
          <span className="text-xs text-warning">Awaiting</span>
        ),
    },
    {
      key: "raised",
      header: "Raised",
      render: (row: ServiceDispute) => (
        <span className="text-xs text-textStrong">{formatDate(row.createdAt)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row: ServiceDispute) => (
        <StatePill
          tone={row.status === "open" ? "danger" : row.status === "resolved" ? "success" : "neutral"}
          label={STATUS_LABEL[row.status]}
        />
      ),
    },
    {
      key: "action",
      header: "",
      render: (row: ServiceDispute) => (
        <Button
          variant="ghost"
          onClick={() => {
            setReading(row);
            setOutcome("completed");
            setNote("");
          }}
        >
          Open
        </Button>
      ),
    },
  ];

  const isOpenCase = reading?.status === "open";
  const open = isOpenCase && !settleDenied;

  return (
    <>
      <FilterSelect
        value={status}
        onChange={(event) => setStatus(event.target.value as DisputeStatus)}
        aria-label="Filter disputes"
        options={[
          { value: "open", label: "Open" },
          { value: "resolved", label: "Settled" },
          { value: "withdrawn", label: "Withdrawn" },
        ]}
      />

      <DirectorySection<ServiceDispute>
        cardTitle="Disputes"
        count={rows.length}
        listSummary={
          status === "open"
            ? "Oldest first. Every day one sits is a day a provider's money is held and a customer has no answer."
            : undefined
        }
        columns={columns}
        data={rows}
        keyExtractor={(row) => row.id}
        isLoading={isLoading}
        error={error}
        onRetry={() => void load()}
        emptyTitle={status === "open" ? "No open disputes" : "Nothing here"}
        emptyDescription={
          status === "open" ? "Disputed bookings appear here for review." : undefined
        }
      />

      <Modal
        open={reading !== null}
        onClose={() => setReading(null)}
        title={reading ? `${reading.reference}, ${reading.bookingNumber ?? ""}` : "Dispute"}
        description={
          isOpenCase
            ? "Read both accounts before settling. The outcome moves the held payment."
            : "This case has been settled."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setReading(null)} disabled={saving}>
              Close
            </Button>
            {isOpenCase && settleDenied && (
              <p className="mr-auto text-[13px] text-textMuted">{settleDenied}</p>
            )}
            {open && (
              <>
                <Button variant="ghost" onClick={() => void saveNote()} disabled={saving || !note.trim()}>
                  {saving ? "Saving…" : "Save as note"}
                </Button>
                <Button onClick={() => void settle()} disabled={saving}>
                  {saving ? "Settling…" : "Settle"}
                </Button>
              </>
            )}
          </>
        }
      >
        {reading && (
          <div className="space-y-4">
            {/* The money, first. It is what the decision actually moves. */}
            <div className="rounded-card border border-border bg-surfaceMuted/60 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[13px] text-textMuted">Held against this booking</span>
                <span className="text-base font-semibold tabular-nums text-textStrong">
                  {formatCurrency(reading.amountHeld)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-textMuted">
                <span>Booking total {formatCurrency(reading.totalAmount)}</span>
                <span>Paid {formatCurrency(reading.amountPaid)}</span>
                <span>Status {reading.bookingStatus ?? "—"}</span>
                {reading.earningsReleasedAt && (
                  <span className="text-danger">
                    Already released {formatDate(reading.earningsReleasedAt)}
                  </span>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-[13px]">
              <div>
                <dt className="text-textMuted">
                  <User className="mr-1 inline size-3 align-[-1px]" aria-hidden />
                  Customer
                </dt>
                <dd className="text-textStrong">{reading.customerName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-textMuted">
                  <Store className="mr-1 inline size-3 align-[-1px]" aria-hidden />
                  Provider
                </dt>
                <dd className="text-textStrong">{reading.storeName ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-textMuted">Service</dt>
                <dd className="text-textStrong">{reading.serviceTitle ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-textMuted">Work marked done</dt>
                <dd className="text-textStrong">
                  {reading.workCompletedAt ? formatDate(reading.workCompletedAt) : "Not yet"}
                </dd>
              </div>
            </dl>

            {/* --- The claim --- */}
            <section className="rounded-card border border-border p-3">
              <p className="text-[13px] font-medium text-textStrong">
                <Scale className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
                {reading.raisedByRole === "customer" ? "The customer says" : "The provider says"}
                <span className="ml-1.5 font-normal text-textMuted">
                  {DISPUTE_REASON_LABELS[reading.reasonCode] ?? reading.reasonCode}
                </span>
              </p>
              <p className="mt-1.5 whitespace-pre-line text-[13px] text-textMuted">
                {reading.description}
              </p>
              {reading.desiredOutcome && (
                <p className="mt-1.5 text-[12.5px] text-textMuted">
                  Asking for:{" "}
                  <span className="font-medium text-textStrong">
                    {DISPUTE_OUTCOME_SOUGHT_LABELS[reading.desiredOutcome] ??
                      reading.desiredOutcome}
                  </span>
                </p>
              )}
              <div className="mt-2">
                <EvidenceGrid
                  evidence={reading.evidence.filter((e) => e.actorRole === reading.raisedByRole)}
                />
              </div>
            </section>

            {/* --- The reply --- */}
            <section className="rounded-card border border-border p-3">
              <p className="text-[13px] font-medium text-textStrong">
                {reading.raisedByRole === "customer" ? "The provider replies" : "The customer replies"}
              </p>
              {reading.respondentStatement ? (
                <>
                  <p className="mt-1.5 whitespace-pre-line text-[13px] text-textMuted">
                    {reading.respondentStatement}
                  </p>
                  {reading.respondentRespondedAt && (
                    <p className="mt-1 text-[12px] text-textMuted">
                      {formatDate(reading.respondentRespondedAt)}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1.5 text-[13px] text-warning">
                  No response filed yet. Consider chasing them before you settle.
                </p>
              )}
              <div className="mt-2">
                <EvidenceGrid
                  evidence={reading.evidence.filter(
                    (e) => e.actorRole !== reading.raisedByRole && e.actorRole !== "admin",
                  )}
                />
              </div>
            </section>

            {reading.evidence.some((e) => e.actorRole === "admin") && (
              <section className="rounded-card border border-border p-3">
                <p className="text-[13px] font-medium text-textStrong">Filed by ODOS</p>
                <div className="mt-2">
                  <EvidenceGrid
                    evidence={reading.evidence.filter((e) => e.actorRole === "admin")}
                  />
                </div>
              </section>
            )}

            {reading.resolutionNote && (
              <section className="rounded-card border border-border bg-surfaceMuted/60 p-3">
                <p className="text-[13px] font-medium text-textStrong">Desk notes</p>
                <p className="mt-1 whitespace-pre-line text-[12.5px] text-textMuted">
                  {reading.resolutionNote}
                </p>
              </section>
            )}

            {reading.status === "resolved" && (
              <section className="rounded-card border border-border p-3">
                <p className="text-[13px] font-medium text-textStrong">
                  <ShieldCheck className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden />
                  {reading.resolution === "completed"
                    ? "Settled for the provider, payment released"
                    : "Settled for the customer, payment held for refund"}
                </p>
                {reading.resolvedAt && (
                  <p className="mt-1 text-[12px] text-textMuted">{formatDate(reading.resolvedAt)}</p>
                )}
              </section>
            )}

            {open && (
              <>
                <fieldset className="space-y-2">
                  <legend className="mb-1 text-[13px] font-medium text-textStrong">Outcome</legend>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-card border border-border p-3">
                    <input
                      type="radio"
                      name="dispute-outcome"
                      checked={outcome === "completed"}
                      onChange={() => setOutcome("completed")}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block text-[13.5px] font-medium text-textStrong">
                        The work stands: release {formatCurrency(reading.amountHeld)} to the provider
                      </span>
                      <span className="block text-[12.5px] text-textMuted">
                        Pays out through the ordinary escrow path; the ledger entry is identical to a
                        customer confirmation, only the recorded reason differs.
                      </span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-card border border-border p-3">
                    <input
                      type="radio"
                      name="dispute-outcome"
                      checked={outcome === "cancelled"}
                      onChange={() => setOutcome("cancelled")}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="block text-[13.5px] font-medium text-textStrong">
                        The work does not stand: hold for refund
                      </span>
                      <span className="block text-[12.5px] text-textMuted">
                        The hold is <strong>not</strong> released. Funds stay in treasury for the
                        existing refund process.
                      </span>
                    </span>
                  </label>
                </fieldset>

                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-textStrong">
                    Why (required to settle)
                  </span>
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={2000}
                    rows={3}
                    className="w-full rounded-card border border-border bg-surface px-3 py-2 text-[13.5px] text-textStrong outline-none focus:border-textStrong"
                    placeholder="What was decided, and on what evidence."
                  />
                  <span className="mt-1 block text-[12px] text-textMuted">
                    Both parties see this, and it stays on the record. &ldquo;Save as note&rdquo; records it without settling.
                  </span>
                </label>
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

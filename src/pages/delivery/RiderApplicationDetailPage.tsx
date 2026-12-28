import { Check, ExternalLink, FileText, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { approveRiderApplication, fetchApplicationDocument, getRiderApplication, rejectRiderApplication } from "@/api/deliveryAdminApi";
import { AdminDetailHeader, AdminPageSkeleton, DecisionBar } from "@/components/admin/AdminShell";
import { DeliveryAccessNotice, ReasonDialog } from "@/components/delivery/DeliveryUi";
import { StatePill } from "@/components/directory/StatePill";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DetailField, DetailFields } from "@/components/ui/DetailList";
import { ErrorState } from "@/components/ui/ErrorState";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useAdminPermissions } from "@/hooks/useAdminPermissions";
import { useRecordDetail } from "@/hooks/useRecordDetail";
import { useToast } from "@/hooks/useToast";
import type { RiderApplicationDetail } from "@/types/delivery";
import { APPLICATION_STATUS_META, vehicleLabel } from "@/utils/deliveryLabels";
import { formatDate, formatDateTime } from "@/utils/format";
import { resolveAdminMediaUrl } from "@/utils/media";

const REJECT_REASONS = [
  "The ID document can't be read",
  "The licence has expired",
  "The name doesn't match the ID",
  "The vehicle photo is missing or unclear",
];

const IMAGE_PATTERN = /\.(png|jpe?g|webp|gif|heic)(\?|$)/i;

function DocumentTile({ label, url, hint }: { label: string; url: string | null; hint: string }) {
  const href = resolveAdminMediaUrl(url);
  if (!href) {
    return (
      <div className="flex min-h-[7.5rem] flex-col justify-between rounded-card border border-dashed border-lineStrong p-3">
        <p className="text-[13.5px] font-medium text-ink">{label}</p>
        <p className="text-[13px] text-textMuted">{hint}</p>
      </div>
    );
  }
  const isImage = IMAGE_PATTERN.test(href);
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="group flex min-h-[7.5rem] flex-col overflow-hidden rounded-card border border-line transition-colors hover:border-lineStrong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
    >
      {isImage ? (
        <img src={href} alt="" className="h-28 w-full bg-surfaceMuted object-cover" loading="lazy" />
      ) : (
        <span className="grid h-28 place-items-center bg-surfaceMuted text-textMuted">
          <FileText className="size-6" aria-hidden />
        </span>
      )}
      <span className="flex items-center justify-between gap-2 px-3 py-2 text-[13.5px] font-medium text-ink">
        {label}
        <ExternalLink className="size-3.5 shrink-0 text-textMuted group-hover:text-ink" aria-hidden />
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
    </a>
  );
}

/** Documents the rider app uploads: private, so each is fetched with the admin's sign-in. */
const PRIVATE_DOCUMENTS = [
  { kind: "id_front", label: "Ghana Card, front" },
  { kind: "id_back", label: "Ghana Card, back" },
  { kind: "selfie", label: "Selfie" },
  { kind: "licence", label: "Driving licence" },
  { kind: "vehicle", label: "Vehicle" },
];

function PrivateDocumentTile({ applicationId, kind, label }: { applicationId: string; kind: string; label: string }) {
  const { token } = useAdminAuth();
  const [file, setFile] = useState<{ url: string; isImage: boolean } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!token) return;
    let url: string | null = null;
    let cancelled = false;
    setFailed(false);
    fetchApplicationDocument(token, applicationId, kind)
      .then((loaded) => {
        if (cancelled) return URL.revokeObjectURL(loaded.url);
        url = loaded.url;
        setFile(loaded);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [token, applicationId, kind]);

  if (!file) {
    return (
      <div className="flex min-h-[7.5rem] flex-col justify-between rounded-card border border-line p-3" aria-busy={!failed}>
        <p className="text-[13.5px] font-medium text-ink">{label}</p>
        <p className="text-[13px] text-textMuted">{failed ? "Couldn't load it. Refresh to try again." : "Loading…"}</p>
      </div>
    );
  }
  return (
    <a
      href={file.url}
      target="_blank"
      rel="noreferrer"
      className="group flex min-h-[7.5rem] flex-col overflow-hidden rounded-card border border-line transition-colors hover:border-lineStrong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25"
    >
      {file.isImage ? (
        <img src={file.url} alt="" className="h-36 w-full bg-surfaceMuted object-contain" />
      ) : (
        <span className="grid h-36 place-items-center bg-surfaceMuted text-textMuted">
          <FileText className="size-6" aria-hidden />
        </span>
      )}
      <span className="flex items-center justify-between gap-2 px-3 py-2 text-[13.5px] font-medium text-ink">
        {label}
        <ExternalLink className="size-3.5 shrink-0 text-textMuted group-hover:text-ink" aria-hidden />
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
    </a>
  );
}

const SAME_DETAIL: Record<string, string> = {
  phone: "phone number",
  ghana_card: "Ghana Card",
  licence: "licence number",
  plate: "number plate",
};

export function RiderApplicationDetailPage() {
  const { applicationId = "" } = useParams();
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const { can, deniedReason } = useAdminPermissions();
  const canView = can("delivery.view");
  const canManage = can("delivery.manage_personnel");
  const [dialog, setDialog] = useState<"approve" | "reject" | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { record: application, isLoading, isRefreshing, error, reload } = useRecordDetail<RiderApplicationDetail>({
    id: applicationId,
    loadDetail: getRiderApplication,
    enabled: canView,
  });

  if (!canView) {
    return <DeliveryAccessNotice reason={deniedReason("deliveryView") ?? "You need the View deliveries permission."} />;
  }
  if (isLoading) return <AdminPageSkeleton blocks={2} />;
  if (error || !application) {
    return <ErrorState description={error ?? "This application couldn't be found."} onRetry={() => void reload()} />;
  }

  const joining = application.vendor ? `${application.vendor.name}'s riders` : "ODOS riders";
  const meta = APPLICATION_STATUS_META[application.status];
  const privateDocs = PRIVATE_DOCUMENTS.filter((document) => application.documents.includes(document.kind));
  const hasLegacyDocs = Boolean(application.idDocumentUrl || application.licenceDocumentUrl || application.vehiclePhotoUrl);
  const hasDocs = hasLegacyDocs || privateDocs.length > 0;
  const licenceExpired =
    application.licenceExpiresAt !== null && new Date(application.licenceExpiresAt).getTime() < Date.now();

  async function decide(kind: "approve" | "reject", reason?: string) {
    if (!token || !application) return;
    setIsSaving(true);
    setActionError(null);
    try {
      if (kind === "approve") {
        await approveRiderApplication(token, application.id);
        showToast({
          title: `${application.fullName} is approved`,
          description: `They've been told in the app and can go online with ${joining}.`,
          tone: "success",
        });
      } else {
        await rejectRiderApplication(token, application.id, reason ?? "");
        showToast({
          title: "Application rejected",
          description: `${application.fullName} has been told why and can apply again.`,
          tone: "success",
        });
      }
      setDialog(null);
      await reload(true);
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : "That didn't work. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <AdminDetailHeader
        eyebrow="Rider application"
        title={application.fullName}
        description={`${application.submittedAt ? `Applied ${formatDate(application.submittedAt)} ` : "Applied "}to join ${joining}`}
        backRoute="/delivery/riders/applications"
        backLabel="Applications"
        onRefresh={() => void reload(true)}
        refreshing={isRefreshing}
      />

      {application.status === "pending" ? (
        canManage ? (
          <DecisionBar
            title="Waiting for your decision"
            description="Check the documents match the details, then approve or reject."
          >
            <Button
              variant="danger"
              leftIcon={<X className="size-4" />}
              onClick={() => {
                setActionError(null);
                setDialog("reject");
              }}
            >
              Reject
            </Button>
            <Button
              leftIcon={<Check className="size-4" />}
              onClick={() => {
                setActionError(null);
                setDialog("approve");
              }}
            >
              Approve
            </Button>
          </DecisionBar>
        ) : (
          <InlineAlert>{deniedReason("deliveryManagePersonnel")}</InlineAlert>
        )
      ) : application.status === "approved" ? (
        <InlineAlert tone="success">
          Approved{application.reviewedAt ? ` on ${formatDateTime(application.reviewedAt)}` : ""}
          {application.reviewedByName ? ` by ${application.reviewedByName}` : application.vendor ? " (invited by the store)" : ""}.{" "}
          {application.courierId ? (
            <Link to={`/delivery/riders/${application.courierId}`} className="font-medium underline">
              Open their rider profile
            </Link>
          ) : null}
        </InlineAlert>
      ) : (
        <InlineAlert tone="warning">
          Rejected{application.reviewedAt ? ` on ${formatDateTime(application.reviewedAt)}` : ""}
          {application.reviewedByName ? ` by ${application.reviewedByName}` : ""}.{" "}
          {application.rejectionReason ? `Reason given: ${application.rejectionReason}` : "No reason was recorded."}
        </InlineAlert>
      )}

      {licenceExpired ? (
        <InlineAlert tone="danger">Their licence expired on {formatDate(application.licenceExpiresAt!)}.</InlineAlert>
      ) : null}

      {application.matches.length > 0 ? (
        <InlineAlert tone="warning">
          <p className="font-medium">Someone with the same details has applied before</p>
          <ul className="mt-1 space-y-1">
            {application.matches.map((match) => (
              <li key={match.applicationId}>
                <Link to={`/delivery/applications/${match.applicationId}`} className="font-medium underline">
                  {match.fullName}
                </Link>
                , {match.status.replace(/_/g, " ")}: same {match.same.map((key) => SAME_DETAIL[key] ?? key).join(" and ")}
              </li>
            ))}
          </ul>
        </InlineAlert>
      ) : null}

      <SectionCard
        title="Documents"
        description="Open each one in a new tab to check it properly."
      >
        {hasDocs ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {privateDocs.map((document) => (
              <PrivateDocumentTile
                key={document.kind}
                applicationId={application.id}
                kind={document.kind}
                label={document.label}
              />
            ))}
            {hasLegacyDocs ? (
              <>
                <DocumentTile label="ID document" url={application.idDocumentUrl} hint="Not uploaded" />
                <DocumentTile label="Driving licence" url={application.licenceDocumentUrl} hint="Not uploaded" />
                <DocumentTile label="Vehicle photo" url={application.vehiclePhotoUrl} hint="Not uploaded" />
              </>
            ) : null}
          </div>
        ) : (
          <p className="text-[13.5px] text-textMuted">
            {canManage
              ? "No documents were uploaded with this application."
              : "Documents are only shown to admins who can manage riders."}
          </p>
        )}
      </SectionCard>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <SectionCard title="Applicant">
          <DetailFields className="-my-2.5">
            <DetailField label="Status" value={<StatePill label={meta.label} tone={meta.tone} />} />
            <DetailField label="Full name" value={application.fullName} />
            <DetailField label="Phone" value={application.phoneNumber ?? "—"} />
            <DetailField label="City" value={application.city ?? "—"} />
            <DetailField label="Region" value={application.region ?? "—"} />
            <DetailField
              label="Joining"
              value={
                application.vendor ? (
                  <Link to={`/stores/full/${application.vendor.id}`} className="underline-offset-2 hover:underline">
                    {application.vendor.name} (invited)
                  </Link>
                ) : (
                  "ODOS riders"
                )
              }
            />
            <DetailField label="Submitted" value={application.submittedAt ? formatDateTime(application.submittedAt) : "—"} />
          </DetailFields>
        </SectionCard>

        <SectionCard title="Vehicle and licence">
          <DetailFields className="-my-2.5">
            <DetailField label="Vehicle" value={vehicleLabel(application.vehicleType)} />
            <DetailField label="Plate" value={application.plateNumber ?? "—"} />
            <DetailField label="Ghana Card" value={application.ghanaCardNumber ?? "—"} />
            <DetailField label="Licence number" value={application.licenceNumber ?? "—"} />
            <DetailField
              label="Licence expires"
              value={application.licenceExpiresAt ? formatDate(application.licenceExpiresAt) : "—"}
            />
          </DetailFields>
        </SectionCard>
      </div>

      <ConfirmDialog
        open={dialog === "approve"}
        title={`Approve ${application.fullName}?`}
        description={`They'll join ${joining}, be told in the ODOS Rider app, and can go online straight away.`}
        confirmLabel="Approve rider"
        isLoading={isSaving}
        onClose={() => setDialog(null)}
        onConfirm={() => void decide("approve")}
        extraContent={
          <div className="space-y-3">
            {!hasDocs ? <InlineAlert tone="warning">There are no documents on this application.</InlineAlert> : null}
            {licenceExpired ? <InlineAlert tone="warning">Their licence has expired.</InlineAlert> : null}
            {actionError ? <InlineAlert tone="danger">{actionError}</InlineAlert> : null}
          </div>
        }
      />

      <ReasonDialog
        open={dialog === "reject"}
        title={`Reject ${application.fullName}'s application?`}
        description="They'll see your reason in the app and can fix it and apply again."
        fieldLabel="What needs fixing?"
        placeholder="e.g. The licence photo is blurred. Upload a clear photo of the front."
        helper="The applicant sees this. Be specific and kind."
        quickReasons={REJECT_REASONS}
        confirmLabel="Reject application"
        danger
        isLoading={isSaving}
        error={actionError}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => void decide("reject", reason)}
      />
    </div>
  );
}

export default RiderApplicationDetailPage;

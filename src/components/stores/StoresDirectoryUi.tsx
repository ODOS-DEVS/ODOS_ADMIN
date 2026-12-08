import clsx from "clsx";
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  FileText,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ShieldOff,
  Store as StoreIcon,
  Trash2,
  Warehouse,
} from "lucide-react";

import {
  TableActionBar,
  TableActionBarItem,
  TableActionsCell,
} from "@/components/ui/IconButton";
import { SkeletonBlock, SkeletonGrid } from "@/components/ui/Skeleton";
import type { Store } from "@/types";

export type StoreDirectorySnapshot = {
  total: number;
  active: number;
  suspended: number;
  draft: number;
};

function initialsFromName(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function StoreMark({ name, logoUrl }: { name: string; logoUrl?: string | null }) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        className="size-10 shrink-0 rounded-xl border border-line object-cover ring-1 ring-accent/10"
      />
    );
  }

  return (
    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-accentSoft text-sm font-semibold text-accent ring-1 ring-accent/10">
      {initialsFromName(name)}
    </span>
  );
}

/**
 * Where ODOS stands on this business.
 *
 * Reads as three different things rather than a traffic light, because they are
 * three different situations: nobody has checked, someone needs to, or it is
 * done. "Awaiting review" is the one with a person waiting at the other end.
 */
export function StoreVerificationCell({ store }: { store: Store }) {
  if (store.verificationStatus === "verified") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
        <BadgeCheck className="size-4 shrink-0" strokeWidth={2} />
        Verified
      </span>
    );
  }

  if (store.verificationStatus === "pending") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-600">
        <FileText className="size-4 shrink-0" strokeWidth={2} />
        Awaiting review
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-textMuted">
      <ShieldOff className="size-4 shrink-0" strokeWidth={2} />
      {store.hasBusinessCertificate ? "Not verified" : "No certificate"}
    </span>
  );
}

export function StoreTableActions({
  store,
  onPreview,
  onDossier,
  onToggleStatus,
  onViewCertificate,
  onToggleVerification,
  onDelete,
  onRestore,
}: {
  store: Store;
  onPreview: () => void;
  onDossier: () => void;
  onToggleStatus: () => void;
  onViewCertificate: () => void;
  onToggleVerification: () => void;
  onDelete: () => void;
  onRestore: () => void;
}) {
  const isSuspended = store.status === "suspended";
  const isVerified = store.verificationStatus === "verified";
  const isClosed = Boolean(store.deletedAt);

  // A closed shop gets one decision: bring it back, or nothing. Offering
  // suspend or verify on a shop that is already off the marketplace is noise,
  // and the restore button disappears once the grace period has run out rather
  // than failing when pressed.
  if (isClosed) {
    return (
      <TableActionsCell>
        <TableActionBar>
          {store.canRestore ? (
            <TableActionBarItem label="Restore store" tone="success" onClick={onRestore}>
              <RotateCcw className="size-4 shrink-0" strokeWidth={2} />
            </TableActionBarItem>
          ) : null}
          <TableActionBarItem label="Open store dossier" onClick={onDossier}>
            <ArrowRight className="size-4 shrink-0" strokeWidth={2} />
          </TableActionBarItem>
        </TableActionBar>
      </TableActionsCell>
    );
  }

  return (
    <TableActionsCell>
      <TableActionBar>
        <TableActionBarItem label="Quick preview" onClick={onPreview}>
          <Eye className="size-4 shrink-0" strokeWidth={2} />
        </TableActionBarItem>
        {store.hasBusinessCertificate ? (
          <TableActionBarItem label="View business certificate" onClick={onViewCertificate}>
            <FileText className="size-4 shrink-0" strokeWidth={2} />
          </TableActionBarItem>
        ) : null}
        {/* Only offered where there is a document to point at. The server
            refuses to verify without one, and a button that always fails is
            worse than no button. */}
        {store.hasBusinessCertificate || isVerified ? (
          <TableActionBarItem
            label={isVerified ? "Remove verified badge" : "Verify this business"}
            tone={isVerified ? "danger" : "success"}
            onClick={onToggleVerification}
          >
            {isVerified ? (
              <ShieldOff className="size-4 shrink-0" strokeWidth={2} />
            ) : (
              <BadgeCheck className="size-4 shrink-0" strokeWidth={2} />
            )}
          </TableActionBarItem>
        ) : null}
        <TableActionBarItem
          label={isSuspended ? "Activate store" : "Suspend store"}
          tone={isSuspended ? "success" : "danger"}
          onClick={onToggleStatus}
        >
          {isSuspended ? (
            <PlayCircle className="size-4 shrink-0" strokeWidth={2} />
          ) : (
            <PauseCircle className="size-4 shrink-0" strokeWidth={2} />
          )}
        </TableActionBarItem>
        <TableActionBarItem label="Close this store" tone="danger" onClick={onDelete}>
          <Trash2 className="size-4 shrink-0" strokeWidth={2} />
        </TableActionBarItem>
        <TableActionBarItem label="Open store dossier" onClick={onDossier}>
          <ArrowRight className="size-4 shrink-0" strokeWidth={2} />
        </TableActionBarItem>
      </TableActionBar>
    </TableActionsCell>
  );
}

export function StoreLocationCell({ store }: { store: Store }) {
  return (
    <div className="min-w-[140px] space-y-0.5">
      <p className="truncate text-sm text-textStrong">{store.location ?? "Not set"}</p>
      <p className="truncate text-xs text-textMuted">
        {store.city}, {store.region}
      </p>
    </div>
  );
}

export function StoreMarketBadge({ name }: { name: string }) {
  const unassigned = name === "Unassigned";
  return (
    <span
      className={clsx(
        "inline-flex max-w-full truncate rounded-lg border px-2.5 py-1 text-xs font-medium",
        unassigned
          ? "border-line bg-surfaceMuted text-textMuted"
          : "border-accent/20 bg-accentSoft text-accent",
      )}
    >
      {name}
    </span>
  );
}

export function StoresDirectorySkeleton() {
  return (
    <div className="space-y-5">
      <SkeletonBlock className="h-24 rounded-xl" />
      <SkeletonGrid count={4} className="grid grid-cols-2 gap-3 lg:grid-cols-4" tileClassName="h-28 rounded-2xl" />
      <SkeletonBlock className="h-10 rounded-xl" />
      <SkeletonBlock className="h-96 rounded-2xl" />
    </div>
  );
}

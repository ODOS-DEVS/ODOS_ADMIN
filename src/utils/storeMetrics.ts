import type { Store, StoreStatus } from "@/types";
import { buildStoreSnapshot } from "@/utils/sectionMetrics";

/**
 * The queues an admin actually works.
 *
 * `awaiting-review` and `closed` are not statuses -- they cut across them. A
 * shop can be active and unchecked, or suspended with a certificate waiting. The
 * two jobs that have a deadline attached are reviewing a certificate and
 * restoring a shop before its grace period runs out, so both get a tab rather
 * than being something an admin has to go looking for.
 */
export type StoreDirectoryTab =
  | "all"
  | "active"
  | "draft"
  | "suspended"
  | "awaiting-review"
  | "closed";

const TAB_STATUS: Record<"active" | "draft" | "suspended", StoreStatus> = {
  active: "active",
  draft: "draft",
  suspended: "suspended",
};

export function filterStoresByTab(stores: Store[], tab: StoreDirectoryTab) {
  if (tab === "all") {
    // Closed shops are hidden here. They are still in the response and still
    // reachable from their own tab, but a directory that mixes them in makes
    // every count read wrong.
    return stores.filter((store) => !store.deletedAt);
  }
  if (tab === "awaiting-review") {
    return stores.filter(
      (store) => store.verificationStatus === "pending" && !store.deletedAt,
    );
  }
  if (tab === "closed") {
    return stores.filter((store) => Boolean(store.deletedAt));
  }
  return stores.filter(
    (store) => store.status === TAB_STATUS[tab] && !store.deletedAt,
  );
}

export function buildStoreDirectorySnapshot(stores: Store[]) {
  return buildStoreSnapshot(stores);
}

/** How many certificates are waiting on someone. Drives the tab's count. */
export function countAwaitingVerification(stores: Store[]) {
  return stores.filter(
    (store) => store.verificationStatus === "pending" && !store.deletedAt,
  ).length;
}

/** How many closed shops can still be brought back. */
export function countRestorable(stores: Store[]) {
  return stores.filter((store) => store.canRestore).length;
}

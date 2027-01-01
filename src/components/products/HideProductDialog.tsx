import { ReasonDialog } from "@/components/delivery/DeliveryUi";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { Product } from "@/types";

/**
 * Confirms taking a product off ODOS. One still waiting for review is being
 * turned down, and the shop is told, so that needs a reason.
 */
export function HideProductDialog({
  product,
  nextStatus,
  isLoading,
  onClose,
  onConfirm,
}: {
  product: Pick<Product, "name" | "status">;
  /** Null while closed. */
  nextStatus: "hidden" | "suspended" | null;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void;
}) {
  const verb = nextStatus === "suspended" ? "Suspend" : "Hide";
  const isReview = product.status === "pending";
  return (
    <>
      <ReasonDialog
        open={Boolean(nextStatus) && isReview}
        title={`Don't approve ${product.name}?`}
        description="Shoppers won't see it, and the shop is told it wasn't approved."
        fieldLabel="Why isn't it approved?"
        placeholder="e.g. Photos show a different brand from the title"
        helper="The shop sees this. Say what to fix so they can submit it again."
        maxLength={500}
        confirmLabel="Don't approve"
        danger
        isLoading={isLoading}
        onClose={onClose}
        onConfirm={onConfirm}
      />
      <ConfirmDialog
        open={Boolean(nextStatus) && !isReview}
        title={`${verb} ${product.name}?`}
        description="Shoppers can't see or buy it until an admin makes it active again. Past orders are kept."
        confirmLabel={`${verb} product`}
        confirmVariant="danger"
        isLoading={isLoading}
        onClose={onClose}
        onConfirm={() => onConfirm()}
      />
    </>
  );
}

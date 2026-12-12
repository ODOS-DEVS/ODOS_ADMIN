import type { ReactNode } from "react";

type EmptyStateProps = {
  /** What is missing, said plainly: "No payout requests". */
  title: string;
  /** Why it is empty, and what would fill it. One sentence. */
  description: ReactNode;
  action?: ReactNode;
};

/**
 * Empty is a state, not an error.
 *
 * The frames' empty states explain the absence and name the next thing —
 * "Vendors haven't asked to withdraw yet. GH₵18.00 is available across 5
 * vendors." — so the reader learns something rather than being told nothing
 * is here. No dashed boxes and no icons: an empty table should look like the
 * table it belongs to.
 */
export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-section font-semibold text-textStrong">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-body text-textMuted">{description}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { SupportEmailDetail } from "@/api/supportEmailApi";
import { CustomerPanel, customerSummary } from "@/components/support/CustomerPanel";
import { EmailMessage } from "@/components/support/EmailMessage";
import { EmailReplyBox, type EmailDraft } from "@/components/support/EmailReplyBox";
import { ErrorState } from "@/components/ui/ErrorState";
import { LoadingState } from "@/components/ui/LoadingState";

/** An email conversation, the box to answer in, and who is writing. */
export function EmailConversation({
  detail,
  error,
  onRetry,
  isVisible,
  canReply,
  canViewAccount,
  signedBy,
  draft,
  onDraft,
  onSend,
  onSendAgain,
  onOpenEmail,
}: {
  detail: SupportEmailDetail | undefined;
  error: string | null;
  onRetry: () => void;
  isVisible: boolean;
  canReply: boolean;
  canViewAccount: boolean;
  signedBy: string;
  draft: EmailDraft;
  onDraft: (draft: EmailDraft) => void;
  onSend: () => Promise<void>;
  onSendAgain: (messageId: string) => Promise<void>;
  onOpenEmail: (threadId: string) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const newestRef = useRef<HTMLLIElement>(null);
  const [isSending, setIsSending] = useState(false);
  const [showCustomer, setShowCustomer] = useState(false);
  const newestId = detail?.messages.at(-1)?.id;

  // Shows the newest email from its first line, however long it is.
  useEffect(() => {
    if (!newestId) return;
    window.requestAnimationFrame(() => {
      const scroller = scrollerRef.current;
      const newest = newestRef.current;
      if (scroller && newest) scroller.scrollTo({ top: newest.offsetTop - scroller.offsetTop - 16 });
    });
  }, [isVisible, newestId]);

  if (!detail) {
    return error ? <ErrorState description={error} onRetry={onRetry} /> : <LoadingState label="Opening the email..." />;
  }

  async function send() {
    if (!draft.body.trim() || isSending) return;
    setIsSending(true);
    await onSend();
    setIsSending(false);
  }

  const panel = <CustomerPanel detail={detail} canViewAccount={canViewAccount} onOpenEmail={onOpenEmail} />;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-lineSoft 2xl:hidden">
          <button
            type="button"
            aria-expanded={showCustomer}
            onClick={() => setShowCustomer((shown) => !shown)}
            className="flex min-h-10 w-full items-center justify-between gap-3 px-4 py-2 text-left text-[13px] text-ink2 hover:bg-surfaceMuted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-accent/20 max-sm:min-h-11 sm:px-5"
          >
            <span className="min-w-0 truncate">{customerSummary(detail)}</span>
            <ChevronDown className={`size-4 shrink-0 transition-transform ${showCustomer ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {showCustomer ? <div className="max-h-[40vh] overflow-y-auto px-4 pb-4 pt-1 sm:px-5">{panel}</div> : null}
        </div>

        <div
          ref={scrollerRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surfaceMuted px-3 py-4 sm:px-4"
        >
          <ul aria-label="Emails" className="space-y-3">
            {detail.messages.map((message) => (
              <li key={message.id} ref={message.id === newestId ? newestRef : undefined}>
                <EmailMessage message={message} canReply={canReply} onSendAgain={() => onSendAgain(message.id)} />
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-lineSoft bg-surface px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          {detail.thread.setAside === "spam" ? (
            <p className="py-2 text-sm text-textMuted">This is in spam. Move it to the inbox to answer it.</p>
          ) : !detail.thread.customerEmail ? (
            <p className="py-2 text-sm text-textMuted">
              This email came without an address to answer. Open it in the support Gmail.
            </p>
          ) : canReply ? (
            <EmailReplyBox
              draft={draft}
              onChange={onDraft}
              onSend={() => void send()}
              isSending={isSending}
              to={detail.thread.customerEmail}
              signedBy={signedBy}
            />
          ) : (
            <p className="py-2 text-sm text-textMuted">Your role can read support messages but not answer them.</p>
          )}
        </div>
      </div>
      <aside aria-label="About the customer" className="hidden w-[272px] shrink-0 overflow-y-auto border-l border-line p-4 2xl:block">
        {panel}
      </aside>
    </div>
  );
}

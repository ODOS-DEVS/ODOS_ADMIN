import { useState } from "react";

import type { SupportEmailMessage } from "@/api/supportEmailApi";
import { EmailAttachments } from "@/components/support/EmailAttachments";
import { formatWait } from "@/components/support/inbox";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { formatDateTime } from "@/utils/format";

const textClass = "whitespace-pre-wrap text-[14px] leading-[22px] text-ink [overflow-wrap:anywhere]";

export function EmailMessage({
  message,
  canReply,
  onSendAgain,
}: {
  message: SupportEmailMessage;
  canReply: boolean;
  onSendAgain: () => Promise<void>;
}) {
  const [showQuoted, setShowQuoted] = useState(false);
  const [isResending, setIsResending] = useState(false);
  // An email that is only a forward has all its words in the quoted part.
  const onlyQuoted = !message.body && Boolean(message.quoted);
  const wasNotSent = message.delivery === "failed" || message.delivery === "unconfirmed";

  return (
    <article className={`rounded-card border px-4 py-3.5 ${message.fromUs ? "border-line bg-navHover" : "border-line bg-surface"}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="min-w-0 text-[13.5px] [overflow-wrap:anywhere]">
          <span className="font-semibold text-ink">
            {message.fromUs ? (message.authorName ?? "ODOS Support, sent from Gmail") : message.fromName}
          </span>
          {message.fromUs || message.fromName === message.fromEmail ? null : (
            <span className="text-textMuted"> {message.fromEmail}</span>
          )}
        </p>
        <p className="text-xs text-textMuted">{formatDateTime(message.sentAt)}</p>
      </header>

      {message.senderConfirmed === false ? (
        <InlineAlert tone="warning" className="mt-3">
          Gmail couldn't confirm this really came from {message.fromEmail}. Don't share order or account details until
          you are sure who it is.
        </InlineAlert>
      ) : null}
      {message.replyTo ? (
        <InlineAlert tone="warning" className="mt-3">
          This email asks for answers to go to {message.replyTo}. Your reply goes to {message.fromEmail}, the address it
          came from.
        </InlineAlert>
      ) : null}

      <p className={`mt-2.5 ${textClass}`}>
        {message.body || (onlyQuoted ? message.quoted : message.attachments.length ? "" : "This email has no text.")}
      </p>
      <EmailAttachments files={message.attachments} />

      {message.copiedTo.length && !message.fromUs ? (
        <p className="mt-2.5 text-xs text-textMuted">Also sent to {message.copiedTo.join(", ")}</p>
      ) : null}

      {message.quoted && !onlyQuoted ? (
        <div className="mt-2.5">
          <button
            type="button"
            aria-expanded={showQuoted}
            onClick={() => setShowQuoted((shown) => !shown)}
            className="rounded-chip text-xs font-medium text-textMuted underline-offset-4 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 max-sm:min-h-11"
          >
            {showQuoted ? "Hide earlier emails" : "Show earlier emails"}
          </button>
          {showQuoted ? (
            <p className={`mt-2 border-l-2 border-line pl-3 !text-[13px] !text-textMuted ${textClass}`}>{message.quoted}</p>
          ) : null}
        </div>
      ) : null}

      {wasNotSent ? (
        <InlineAlert tone="danger" className="mt-3">
          <p>
            {message.delivery === "failed" ? "Not sent. " : ""}
            {message.deliveryProblem}
          </p>
          {canReply ? (
            <button
              type="button"
              disabled={isResending}
              onClick={() => {
                setIsResending(true);
                void onSendAgain().finally(() => setIsResending(false));
              }}
              className="mt-1 font-semibold underline underline-offset-4 disabled:opacity-60 max-sm:min-h-11"
            >
              {isResending ? "Sending…" : message.delivery === "failed" ? "Send again" : "Send again anyway"}
            </button>
          ) : null}
        </InlineAlert>
      ) : message.fromUs ? (
        <p className="mt-2.5 text-xs text-textMuted">
          {message.delivery === "sending"
            ? "Sending…"
            : message.answeredAfterSeconds === null
              ? "Sent"
              : `Sent, ${formatWait(message.answeredAfterSeconds)} after they wrote`}
        </p>
      ) : null}
    </article>
  );
}

import { Paperclip, Send, X } from "lucide-react";
import { useEffect, useRef } from "react";

import { formatSize } from "@/components/support/EmailAttachments";
import { SavedReplies, withSavedReply } from "@/components/support/SavedReplies";
import { Button } from "@/components/ui/Button";

const ACCEPTED = ".jpg,.jpeg,.png,.gif,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt";

/** A reply being written. Kept by the page, so looking at another conversation doesn't lose it. */
export type EmailDraft = { body: string; files: File[]; clientKey: string };

export const newDraft = (): EmailDraft => ({ body: "", files: [], clientKey: crypto.randomUUID() });

export function EmailReplyBox({
  draft,
  onChange,
  onSend,
  onSendAndNext,
  isSending,
  to,
  customerName,
  signedBy,
}: {
  draft: EmailDraft;
  onChange: (draft: EmailDraft) => void;
  onSend: () => void;
  /** Sends, then opens whoever has waited longest. Missing when nobody else is waiting. */
  onSendAndNext?: () => void;
  isSending: boolean;
  to: string;
  customerName: string;
  signedBy: string;
}) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);

  // Grows with the reply, up to a third of the screen. Measured again when its width changes,
  // which is also how it finds out that a phone has brought it on screen.
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    let width = -1;
    const fit = () => {
      width = field.clientWidth;
      if (!width) return;
      field.style.height = "auto";
      field.style.height = `${Math.min(field.scrollHeight, window.innerHeight / 3)}px`;
    };
    fit();
    const observer = new ResizeObserver(() => field.clientWidth !== width && fit());
    observer.observe(field);
    return () => observer.disconnect();
  }, [draft.body]);

  return (
    <div className="rounded-card border border-lineStrong bg-surface transition-colors focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15">
      <textarea
        ref={fieldRef}
        value={draft.body}
        onChange={(event) => onChange({ ...draft, body: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            if (event.shiftKey && onSendAndNext) onSendAndNext();
            else onSend();
          }
        }}
        placeholder="Write your reply"
        aria-label="Reply"
        rows={2}
        maxLength={10_000}
        readOnly={isSending}
        className="block w-full resize-none bg-transparent px-3 pb-1 pt-2.5 text-[13.5px] leading-5 text-ink outline-none placeholder:text-textSubtle max-sm:text-base"
      />
      {draft.files.length ? (
        <ul className="flex flex-wrap gap-2 px-3 pb-1 pt-1">
          {draft.files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-control border border-line bg-surfaceMuted pl-2.5 text-[12.5px] text-ink"
            >
              <span className="truncate">{file.name}</span>
              <span className="shrink-0 text-textMuted">{formatSize(file.size)}</span>
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                disabled={isSending}
                onClick={() => onChange({ ...draft, files: draft.files.filter((_, at) => at !== index) })}
                className="flex size-7 items-center justify-center rounded-control text-textMuted hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 max-sm:size-11"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center gap-1 p-1.5 pl-3">
        <p title={`To ${to}`} className="min-w-0 flex-1 truncate text-xs text-textMuted">
          Signed {signedBy}, ODOS Support
        </p>
        <input
          ref={filesRef}
          type="file"
          multiple
          accept={ACCEPTED}
          className="hidden"
          aria-label="Attach files"
          onChange={(event) => {
            onChange({ ...draft, files: [...draft.files, ...Array.from(event.target.files ?? [])] });
            event.target.value = "";
          }}
        />
        <SavedReplies
          customerName={customerName}
          draft={draft.body}
          onPick={(text) => {
            onChange({ ...draft, body: withSavedReply(draft.body, text) });
            fieldRef.current?.focus();
          }}
        />
        <Button
          variant="ghost"
          className="!size-8 !p-0 max-sm:!size-11"
          aria-label="Attach files"
          title="Attach files"
          disabled={isSending}
          onClick={() => filesRef.current?.click()}
        >
          <Paperclip className="size-4" aria-hidden />
        </Button>
        {onSendAndNext ? (
          <Button
            variant="secondary"
            className="!h-8 max-sm:hidden"
            onClick={onSendAndNext}
            disabled={!draft.body.trim() || isSending}
            title="Ctrl or ⌘ + Shift + Enter"
          >
            Send and next
          </Button>
        ) : null}
        <Button
          className="!h-8 max-sm:!h-11"
          onClick={onSend}
          isLoading={isSending}
          disabled={!draft.body.trim()}
          title="Ctrl or ⌘ + Enter"
          leftIcon={<Send className="size-4" aria-hidden />}
        >
          Send
        </Button>
      </div>
    </div>
  );
}

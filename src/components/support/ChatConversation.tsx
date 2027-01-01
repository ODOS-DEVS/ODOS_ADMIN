import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { MessageAttachment } from "@/components/support/MessageAttachment";
import { SavedReplies, withSavedReply } from "@/components/support/SavedReplies";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingState } from "@/components/ui/LoadingState";
import type { SupportChatMessage } from "@/types";
import { formatDateTime } from "@/utils/format";

function dayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

/** The messages of a chat and the box to answer in. */
export function ChatConversation({
  messages,
  isLoading,
  isVisible,
  canReply,
  adminId,
  customerName,
  draft,
  onDraft,
  onSend,
}: {
  messages: SupportChatMessage[];
  isLoading: boolean;
  /** On a phone it is hidden behind the list until tapped, and a hidden pane can't scroll. */
  isVisible: boolean;
  canReply: boolean;
  adminId?: string;
  customerName: string;
  draft: string;
  onDraft: (text: string) => void;
  onSend: () => Promise<void>;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [isSending, setIsSending] = useState(false);
  const newestId = messages.at(-1)?.id;

  useEffect(() => {
    if (!newestId) return;
    window.requestAnimationFrame(() => {
      const node = scrollerRef.current;
      node?.scrollTo({ top: node.scrollHeight });
    });
  }, [isVisible, newestId]);

  async function send() {
    if (!draft.trim() || isSending) return;
    setIsSending(true);
    await onSend();
    setIsSending(false);
  }

  return (
    <>
      <div
        ref={scrollerRef}
        role="log"
        aria-label="Messages"
        aria-live="polite"
        className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain bg-surfaceMuted p-3"
      >
        {isLoading && messages.length === 0 ? (
          <LoadingState label="Loading messages..." />
        ) : messages.length === 0 ? (
          <EmptyState title="No messages yet" description="This conversation is open and ready for the first reply." />
        ) : (
          messages.map((message, index) => {
            const isAdmin = message.senderRole === "admin" || message.senderUserId === adminId;
            const day = dayLabel(message.time);
            const isNewDay = index === 0 || dayLabel(messages[index - 1].time) !== day;
            return (
              <div key={message.id}>
                {isNewDay ? (
                  <div className="flex items-center gap-3 py-2">
                    <div className="h-px flex-1 bg-line" />
                    <span className="text-xs text-textMuted">{day}</span>
                    <div className="h-px flex-1 bg-line" />
                  </div>
                ) : null}
                <div className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-card px-3 py-2 [overflow-wrap:anywhere] sm:max-w-[72%] ${
                      isAdmin
                        ? "rounded-br-md bg-navSelected text-ink"
                        : "rounded-bl-md border border-line bg-surface text-ink"
                    }`}
                  >
                    <MessageAttachment message={message} />
                    {message.text ? (
                      <p className={`whitespace-pre-wrap text-[13.5px] leading-5 ${message.attachmentUrl ? "mt-2" : ""}`}>
                        {message.text}
                      </p>
                    ) : null}
                    <p className="mt-1 text-xs text-textMuted">
                      {formatDateTime(message.time)}
                      {isAdmin && message.isRead ? ", Seen" : ""}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-lineSoft bg-surface p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        {canReply ? (
            <div className="flex items-end gap-1 rounded-card border border-lineStrong bg-surface p-1.5 pl-3 transition-colors focus-within:border-accent focus-within:ring-[3px] focus-within:ring-accent/15">
              <textarea
                ref={fieldRef}
                value={draft}
                onChange={(event) => onDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey) return;
                  event.preventDefault();
                  void send();
                }}
                placeholder="Write a reply"
                title="Enter sends it, Shift+Enter starts a new line"
                aria-label="Reply"
                rows={draft.includes("\n") ? 4 : 1}
                className="min-h-8 max-h-40 flex-1 resize-none bg-transparent py-1.5 text-[13.5px] leading-5 text-ink outline-none placeholder:text-textSubtle max-sm:text-base"
              />
              <SavedReplies
                customerName={customerName}
                draft={draft}
                onPick={(text) => {
                  onDraft(withSavedReply(draft, text));
                  fieldRef.current?.focus();
                }}
              />
              <Button
                className="!h-8 shrink-0 max-sm:!h-11"
                onClick={() => void send()}
                isLoading={isSending}
                disabled={!draft.trim()}
                leftIcon={<Send className="size-4" />}
              >
                Send
              </Button>
            </div>
        ) : (
          <p className="py-2 text-sm text-textMuted">Your role can read support messages but not answer them.</p>
        )}
      </div>
    </>
  );
}

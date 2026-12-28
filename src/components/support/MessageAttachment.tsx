import { FileText } from "lucide-react";
import { useState } from "react";

import type { SupportChatMessage } from "@/types";
import { resolveAdminMediaUrl } from "@/utils/media";

/** The photo, voice note or file sent with a support message. */
export function MessageAttachment({ message }: { message: SupportChatMessage }) {
  const [broken, setBroken] = useState(false);
  const url = resolveAdminMediaUrl(message.attachmentUrl);
  if (!url) return null;

  if (message.attachmentType === "audio") {
    return <audio controls preload="metadata" src={url} aria-label="Voice message" className="h-11 w-64 max-w-full" />;
  }

  const isPhoto = message.attachmentType === "image";
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block max-w-full">
      {isPhoto && !broken ? (
        <img
          src={url}
          alt="Photo sent in this chat. Opens full size"
          onError={() => setBroken(true)}
          className="size-56 max-w-full rounded-control border border-line object-cover"
        />
      ) : (
        <span className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink underline underline-offset-2">
          <FileText className="size-4 shrink-0" aria-hidden />
          {message.attachmentName || (isPhoto ? "Open photo" : "Open file")}
        </span>
      )}
    </a>
  );
}

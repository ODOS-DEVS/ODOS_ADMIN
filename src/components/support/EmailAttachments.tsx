import { Download, FileText } from "lucide-react";
import { useEffect, useState } from "react";

import { fetchSupportAttachment, type SupportEmailAttachment } from "@/api/supportEmailApi";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";

const PICTURES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

export function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function EmailAttachments({ files }: { files: SupportEmailAttachment[] }) {
  if (!files.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-2">
      {files.map((file) => (
        <li key={file.id} className="max-w-full">
          <Attachment file={file} />
        </li>
      ))}
    </ul>
  );
}

function Attachment({ file }: { file: SupportEmailAttachment }) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const isPicture = file.available && PICTURES.has(file.contentType);
  const [preview, setPreview] = useState<string | null>(null);
  const [isOpening, setIsOpening] = useState(false);

  useEffect(() => {
    if (!token || !isPicture) return;
    let url: string | null = null;
    let closed = false;
    void fetchSupportAttachment(token, file.id)
      .then((blob) => {
        // The server sends anything that isn't really a picture as a plain download.
        if (closed || !PICTURES.has(blob.type)) return;
        url = URL.createObjectURL(blob);
        setPreview(url);
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.id, isPicture, token]);

  if (!file.available) {
    return (
      <span className="inline-flex items-center gap-2 rounded-control border border-dashed border-lineStrong px-3 py-2 text-[13px] text-textMuted">
        <FileText className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {file.filename} ({formatSize(file.size)}) isn't kept here. Open the email in Gmail to see it.
        </span>
      </span>
    );
  }

  async function open() {
    if (!token) return;
    setIsOpening(true);
    try {
      const url = URL.createObjectURL(await fetchSupportAttachment(token, file.id));
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      showToast({
        title: "File not opened",
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setIsOpening(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void open()}
      disabled={isOpening}
      title={`Download ${file.filename}`}
      className="flex max-w-full items-center gap-2.5 rounded-control border border-line bg-surface p-1.5 pr-3 text-left text-[13px] text-ink hover:border-textSubtle focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/20 disabled:opacity-60"
    >
      {preview ? (
        <img src={preview} alt="" className="size-14 shrink-0 rounded-chip object-cover" />
      ) : (
        <span className="flex size-9 shrink-0 items-center justify-center rounded-chip bg-navSelected text-ink2">
          <FileText className="size-4" aria-hidden />
        </span>
      )}
      <span className="min-w-0">
        <span className="block truncate font-medium">{file.filename}</span>
        <span className="block text-xs text-textMuted">{formatSize(file.size)}</span>
      </span>
      <Download className="size-4 shrink-0 text-textMuted" aria-hidden />
    </button>
  );
}

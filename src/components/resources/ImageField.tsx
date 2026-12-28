import { ImageIcon, Upload, X } from "lucide-react";
import { useRef, useState } from "react";

import { ApiError } from "@/api/client";
import { uploadImageToCloudinary } from "@/api/guideVideosApi";
import { Button } from "@/components/ui/Button";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function uploadErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) {
    return "Uploads are signed by the guide-video endpoint, which needs the Manage guides permission. Paste an https:// link instead, or ask a super admin.";
  }
  return error instanceof Error ? error.message : "Please try again.";
}

/**
 * An image chosen by upload (straight to Cloudinary, signed by the API) or by
 * pasting an https link, with a preview. Used for covers, step screenshots,
 * image blocks and video thumbnails.
 */
export function ImageField({
  value,
  onChange,
  disabled = false,
  aspect = "wide",
  placeholder = "https://…/image.jpg",
  id,
}: {
  value: string;
  onChange: (url: string) => void;
  disabled?: boolean;
  aspect?: "wide" | "square" | "compact";
  placeholder?: string;
  id?: string;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [broken, setBroken] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file || !token) return;
    if (!file.type.startsWith("image/")) {
      showToast({ title: "That isn't an image", description: "Choose a JPG, PNG or WebP file.", tone: "error" });
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      showToast({ title: "That image is too large", description: "Keep images under 10MB.", tone: "error" });
      return;
    }
    setPercent(0);
    try {
      const result = await uploadImageToCloudinary(token, file, setPercent);
      setBroken(false);
      onChange(result.url);
    } catch (error) {
      showToast({ title: "Upload failed", description: uploadErrorMessage(error), tone: "error" });
    } finally {
      setPercent(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const previewClass =
    aspect === "square" ? "size-24" : aspect === "compact" ? "h-16 w-28" : "aspect-[16/9] w-full max-w-sm";

  return (
    <div className="space-y-2">
      {value ? (
        <div className={`relative overflow-hidden rounded-card border border-line bg-surfaceMuted ${previewClass}`}>
          {broken ? (
            <div className="flex size-full items-center justify-center px-2 text-center text-[12.5px] text-textMuted">
              Couldn't load this image
            </div>
          ) : (
            <img src={value} alt="" className="size-full object-cover" onError={() => setBroken(true)} onLoad={() => setBroken(false)} />
          )}
          {!disabled ? (
            <button
              type="button"
              onClick={() => onChange("")}
              className="max-sm:size-10 absolute right-1.5 top-1.5 inline-flex size-7 items-center justify-center rounded-full bg-ink/70 text-white hover:bg-ink"
              aria-label="Remove image"
              title="Remove image"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        <Button
          variant="secondary"
          leftIcon={value ? <ImageIcon className="size-4" /> : <Upload className="size-4" />}
          onClick={() => inputRef.current?.click()}
          disabled={disabled || percent !== null}
        >
          {percent !== null ? `Uploading… ${percent}%` : value ? "Replace" : "Upload"}
        </Button>
        <input
          id={id}
          className="app-input min-w-[12rem] flex-1"
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => {
            setBroken(false);
            onChange(event.target.value);
          }}
        />
      </div>
      {percent !== null ? (
        <div className="h-1 w-full max-w-sm overflow-hidden rounded-full bg-navSelected">
          <div className="h-full rounded-full bg-ink2" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
    </div>
  );
}

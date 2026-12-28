import clsx from "clsx";
import { CheckCircle2, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { uploadGuideVideoToCloudinary, type GuideVideo } from "@/api/guideVideosApi";
import { ImageField, uploadErrorMessage } from "@/components/resources/ImageField";
import { ResourcePlayer } from "@/components/resources/ResourceContent";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";
import type { ResourceDraft, VideoSourceMode } from "@/utils/resources/resourceDraft";
import { formatDuration, parseDuration, parseVideoUrl } from "@/utils/resources/videoSource";

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const MODES: Array<{ value: VideoSourceMode; label: string; hint: string }> = [
  { value: "guide", label: "Guided video", hint: "Reuse a video already attached to the app's guides — one asset, managed in one place." },
  { value: "upload", label: "Upload", hint: "Send a file straight to Odos's video storage." },
  { value: "link", label: "YouTube, Vimeo or link", hint: "Paste a YouTube or Vimeo link, or an https link to a video file." },
];

type VideoPatch = Partial<
  Pick<
    ResourceDraft,
    | "videoSource"
    | "guideVideoId"
    | "videoUrl"
    | "videoProvider"
    | "videoThumbnailUrl"
    | "videoPublicId"
    | "videoWidth"
    | "videoHeight"
    | "durationSeconds"
    | "title"
  >
>;

export function VideoSourceField({
  draft,
  onChange,
  guideVideos,
  guideVideosError,
  error,
  disabled = false,
  optional = false,
}: {
  draft: ResourceDraft;
  onChange: (patch: VideoPatch) => void;
  guideVideos: GuideVideo[] | null;
  guideVideosError: string | null;
  error?: string;
  disabled?: boolean;
  optional?: boolean;
}) {
  const { token } = useAdminAuth();
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [durationText, setDurationText] = useState(() =>
    draft.durationSeconds ? formatDuration(draft.durationSeconds) : "",
  );

  const selectedGuide = useMemo(
    () => guideVideos?.find((video) => video.id === draft.guideVideoId) ?? null,
    [guideVideos, draft.guideVideoId],
  );
  const parsedLink = draft.videoSource === "link" && draft.videoUrl.trim() ? parseVideoUrl(draft.videoUrl) : null;

  const handleFile = async (file: File | undefined) => {
    if (!file || !token) return;
    if (file.size > MAX_VIDEO_BYTES) {
      showToast({ title: "That video is too large", description: "Keep uploads under 100MB, or link it from YouTube.", tone: "error" });
      return;
    }
    setPercent(0);
    try {
      const result = await uploadGuideVideoToCloudinary(token, file, setPercent, "resources");
      onChange({
        videoUrl: result.videoUrl,
        videoProvider: "cloudinary",
        videoThumbnailUrl: draft.videoThumbnailUrl || result.thumbnailUrl,
        videoPublicId: result.publicId,
        videoWidth: result.width,
        videoHeight: result.height,
        durationSeconds: result.durationSeconds,
        title: draft.title || file.name.replace(/\.[^.]+$/, ""),
      });
      setDurationText(result.durationSeconds ? formatDuration(result.durationSeconds) : "");
      showToast({ title: "Video uploaded", description: "Save to keep it with this resource.", tone: "success" });
    } catch (uploadError) {
      showToast({ title: "Upload failed", description: uploadErrorMessage(uploadError), tone: "error" });
    } finally {
      setPercent(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // What the preview plays.
  const preview =
    draft.videoSource === "guide"
      ? selectedGuide
        ? { videoUrl: selectedGuide.videoUrl, thumbnailUrl: selectedGuide.thumbnailUrl }
        : null
      : draft.videoUrl.trim()
        ? { videoUrl: draft.videoUrl.trim(), thumbnailUrl: draft.videoThumbnailUrl || null }
        : null;

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Where the video comes from" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {MODES.map((mode) => (
          <button
            key={mode.value}
            type="button"
            role="radio"
            aria-checked={draft.videoSource === mode.value}
            disabled={disabled}
            onClick={() => onChange({ videoSource: mode.value })}
            className={clsx(
              "rounded-card border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed",
              draft.videoSource === mode.value ? "border-ink bg-surface ring-1 ring-ink" : "border-line bg-surface hover:bg-surfaceMuted",
            )}
          >
            <span className="block text-[13.5px] font-medium text-ink">{mode.label}</span>
            <span className="mt-0.5 block text-[12px] leading-4 text-textMuted">{mode.hint}</span>
          </button>
        ))}
      </div>

      {draft.videoSource === "guide" ? (
        <FormField
          label="Guided video"
          helper="Edits to the guided video (a new file, a new thumbnail) show up here too, because it is the same asset."
          error={guideVideosError ?? undefined}
        >
          <select
            className="app-select"
            value={draft.guideVideoId}
            disabled={disabled || !guideVideos}
            onChange={(event) => {
              const video = guideVideos?.find((entry) => entry.id === event.target.value);
              onChange({
                guideVideoId: event.target.value,
                title: draft.title || video?.title || "",
              });
            }}
          >
            <option value="">{guideVideos ? (guideVideos.length ? "Choose a guided video…" : "No guided videos yet") : "Loading…"}</option>
            {guideVideos?.map((video) => (
              <option key={video.id} value={video.id}>
                {video.title} — {video.guideSlug}
                {video.durationSeconds ? ` (${formatDuration(video.durationSeconds)})` : ""}
                {video.isPublished ? "" : " · hidden in app"}
              </option>
            ))}
          </select>
        </FormField>
      ) : null}

      {draft.videoSource === "upload" ? (
        <FormField label="Video file" helper="MP4, MOV or WebM, up to 100MB. Uploads go straight from this browser to storage.">
          <div className="space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/x-m4v"
              className="hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                leftIcon={<Upload className="size-4" />}
                onClick={() => fileRef.current?.click()}
                disabled={disabled || percent !== null}
              >
                {percent !== null ? `Uploading… ${percent}%` : draft.videoUrl && draft.videoProvider === "cloudinary" ? "Replace video" : "Choose a video"}
              </Button>
              {draft.videoUrl && draft.videoProvider === "cloudinary" && percent === null ? (
                <span className="inline-flex items-center gap-1 text-[13px] text-success-text">
                  <CheckCircle2 className="size-4" aria-hidden /> Uploaded
                </span>
              ) : null}
            </div>
            {percent !== null ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-navSelected">
                <div className="h-full rounded-full bg-ink2" style={{ width: `${percent}%` }} />
              </div>
            ) : null}
          </div>
        </FormField>
      ) : null}

      {draft.videoSource === "link" ? (
        <FormField
          label="Video link"
          helper={
            parsedLink && parsedLink.ok
              ? parsedLink.provider === "youtube"
                ? "YouTube — plays through youtube-nocookie.com, so viewers aren't tracked until they press play."
                : parsedLink.provider === "vimeo"
                  ? "Vimeo — plays in Vimeo's player."
                  : "A direct video file — plays in the site's own player."
              : "e.g. https://www.youtube.com/watch?v=… or https://vimeo.com/…"
          }
          error={parsedLink && !parsedLink.ok ? parsedLink.reason : undefined}
        >
          <input
            className="app-input"
            value={draft.videoUrl}
            disabled={disabled}
            placeholder="https://"
            onChange={(event) => {
              const value = event.target.value;
              const parsed = parseVideoUrl(value);
              onChange({ videoUrl: value, videoProvider: parsed.ok ? parsed.provider : "" });
            }}
          />
        </FormField>
      ) : null}

      {draft.videoSource !== "guide" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
          <FormField label="Thumbnail" optional helper="Shown before the video plays and on cards. Uploads make one automatically.">
            <ImageField
              aspect="compact"
              value={draft.videoThumbnailUrl}
              disabled={disabled}
              onChange={(url) => onChange({ videoThumbnailUrl: url })}
            />
          </FormField>
          <FormField label="Length" optional helper="m:ss">
            <input
              className="app-input"
              inputMode="numeric"
              value={durationText}
              disabled={disabled}
              placeholder="3:20"
              onChange={(event) => {
                setDurationText(event.target.value);
                onChange({ durationSeconds: parseDuration(event.target.value) });
              }}
            />
          </FormField>
        </div>
      ) : null}

      {error ? <p className="text-[12.5px] text-danger-text">{error}</p> : null}

      {preview ? (
        <div className="space-y-1.5">
          <p className="text-[12.5px] font-medium text-textMuted">Player preview</p>
          <ResourcePlayer
            title={draft.title}
            videoUrl={preview.videoUrl}
            thumbnailUrl={preview.thumbnailUrl}
            className="max-w-xl"
          />
        </div>
      ) : optional ? (
        <p className="text-[12.5px] text-textMuted">Optional for this type — leave it empty to publish without a video.</p>
      ) : null}
    </div>
  );
}

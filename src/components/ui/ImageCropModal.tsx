import Cropper from "react-easy-crop";
import { X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useOverlayLock } from "@/hooks/useOverlayLock";

import { Button } from "@/components/ui/Button";
import { cropImageFile, type CroppedAreaPixels } from "@/utils/cropImage";

type ImageCropModalProps = {
  file: File | null;
  open: boolean;
  aspect?: number;
  eyebrow?: string;
  title?: string;
  description?: string;
  outputLabel?: string;
  outputDescription?: string;
  onClose: () => void;
  onConfirm: (file: File) => void;
};

export function ImageCropModal({
  file,
  open,
  aspect = 4 / 5,
  eyebrow = "Crop image",
  title = "Choose the framing shoppers will see",
  description = "Move and zoom the image until the most important part sits nicely in the frame.",
  outputLabel = "4:5 portrait crop",
  outputDescription = "Best for product cards, detail galleries, and clean merchandising.",
  onClose,
  onConfirm,
}: ImageCropModalProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<CroppedAreaPixels | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const imageUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }
    };
  }, [imageUrl]);

  useEffect(() => {
    if (!open) {
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      setIsSaving(false);
    }
  }, [open]);

  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const savingRef = useRef(isSaving);
  savingRef.current = isSaving;
  const isVisible = Boolean(open && file && imageUrl);
  useOverlayLock(panelRef, isVisible);

  // Escape closes (unless a crop is being saved); focus moves in and is restored after.
  useEffect(() => {
    if (!isVisible) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingRef.current) closeRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isVisible]);

  if (!open || !file || !imageUrl) {
    return null;
  }

  async function handleConfirm() {
    if (!croppedAreaPixels || !file) {
      return;
    }

    setIsSaving(true);
    try {
      const croppedFile = await cropImageFile(file, croppedAreaPixels);
      onConfirm(croppedFile);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 !m-0 flex animate-fade-in items-end justify-center bg-ink/60 sm:items-center sm:p-4">
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-eyebrow={eyebrow}
        className="outline-none flex max-h-[calc(100dvh-2rem)] w-full max-w-6xl animate-sheet-in flex-col overflow-y-auto rounded-t-panel bg-surface shadow-overlay sm:rounded-panel"
      >
        <div className="flex items-start justify-between gap-4 border-b border-lineSoft px-5 py-4">
          <div className="min-w-0">
            <h3 id={titleId} className="font-display text-lg font-semibold leading-6 text-ink">{title}</h3>
            <p className="mt-1 max-w-2xl text-[13.5px] text-textMuted">{description}</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            title="Close"
            className="-mr-1.5 grid size-8 shrink-0 place-items-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink disabled:opacity-50 max-sm:size-10"
            onClick={onClose}
            disabled={isSaving}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="relative h-[360px] overflow-hidden rounded-card bg-ink sm:h-[520px]">
            <Cropper
              image={imageUrl}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, pixels) => setCroppedAreaPixels(pixels)}
            />
          </div>

          <div className="flex flex-col">
            <label className="block text-[13px] font-medium text-ink" htmlFor="crop-zoom">
              Zoom
            </label>
            <input
              id="crop-zoom"
              className="mt-2 w-full accent-accent"
              type="range"
              min="1"
              max="3"
              step="0.01"
              value={zoom}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
            <p className="mt-1.5 text-[12.5px] text-textMuted">Drag the image to move it; use the slider to zoom.</p>

            <dl className="mt-6 border-t border-lineSoft pt-4">
              <dt className="text-[13px] text-textMuted">Output</dt>
              <dd className="mt-1 text-sm font-medium text-ink">{outputLabel}</dd>
              <dd className="mt-1 text-[13px] text-textMuted">{outputDescription}</dd>
            </dl>

            <div className="mt-6 flex gap-2 lg:mt-auto">
              <Button variant="secondary" className="flex-1" onClick={onClose} disabled={isSaving}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                onClick={() => void handleConfirm()}
                disabled={!croppedAreaPixels}
                isLoading={isSaving}
              >
                {isSaving ? "Cropping…" : "Use crop"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

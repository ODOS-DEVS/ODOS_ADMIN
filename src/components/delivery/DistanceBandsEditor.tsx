import { Plus, Trash2 } from "lucide-react";

import type { DistanceBandDraft } from "@/api/deliverySettingsApi";
import { Button } from "@/components/ui/Button";

const MOST_BANDS = 8;
const MOST_KM = 100;
const MOST_PRICE = 1000;

/** "12" or "12.50" as a number; null for anything else. */
export function parseAmount(value: string): number | null {
  return /^\d+(\.\d{1,2})?$/.test(value.trim()) ? Number(value) : null;
}

/** One message per band (null when it is fine), by the same rules the API saves with. */
export function checkBands(bands: DistanceBandDraft[]): Array<string | null> {
  const parsed = bands.map((band) => ({
    upToKm: parseAmount(band.upToKm),
    day: parseAmount(band.day),
    fast: parseAmount(band.fast),
  }));
  return parsed.map(({ upToKm, day, fast }, index) => {
    if (upToKm === null || upToKm <= 0 || upToKm > MOST_KM) return `Enter a distance above 0 and up to ${MOST_KM} km.`;
    if (day === null || fast === null || day > MOST_PRICE || fast > MOST_PRICE) {
      return `Enter both prices in cedis, up to ${MOST_PRICE.toLocaleString()}.`;
    }
    if (fast < day) return "Fast delivery can't cost less than day delivery.";
    const nearer = parsed[index - 1];
    if (!nearer) return null;
    if (nearer.upToKm !== null && upToKm <= nearer.upToKm) return "Each distance must be longer than the one before it.";
    if ((nearer.day !== null && day < nearer.day) || (nearer.fast !== null && fast < nearer.fast)) {
      return `Up to ${upToKm} km can't cost less than up to ${nearer.upToKm ?? "the one before"} km.`;
    }
    return null;
  });
}

const COLUMNS: Array<{ key: keyof DistanceBandDraft; label: string }> = [
  { key: "upToKm", label: "Up to (km)" },
  { key: "day", label: "Day (GH₵)" },
  { key: "fast", label: "Fast (GH₵)" },
];

const ROW = "grid grid-cols-[1fr_1fr_1fr_2.75rem] items-center gap-2 sm:gap-3";

export function DistanceBandsEditor({
  bands,
  errors,
  onChange,
}: {
  bands: DistanceBandDraft[];
  errors: Array<string | null>;
  onChange: (bands: DistanceBandDraft[]) => void;
}) {
  return (
    <div>
      <div className={`${ROW} mb-1.5 text-[13px] font-medium text-ink`} aria-hidden>
        {COLUMNS.map((column) => (
          <span key={column.key}>{column.label}</span>
        ))}
      </div>
      <ol className="space-y-2">
        {bands.map((band, index) => (
          <li key={index}>
            <div className={ROW}>
              {COLUMNS.map((column) => (
                <input
                  key={column.key}
                  className={`app-input ${errors[index] ? "border-danger" : ""}`}
                  inputMode="decimal"
                  aria-label={`${column.label}, distance ${index + 1}`}
                  aria-invalid={errors[index] ? true : undefined}
                  aria-describedby={errors[index] ? `band-error-${index}` : undefined}
                  value={band[column.key]}
                  onChange={(event) =>
                    onChange(bands.map((item, at) => (at === index ? { ...item, [column.key]: event.target.value } : item)))
                  }
                />
              ))}
              <button
                type="button"
                onClick={() => onChange(bands.filter((_, at) => at !== index))}
                disabled={bands.length === 1}
                aria-label={`Remove distance ${index + 1}`}
                title="Remove"
                className="grid size-9 place-items-center rounded-control text-textMuted transition-colors hover:bg-navHover hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 max-sm:size-11"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
            {errors[index] ? (
              <p id={`band-error-${index}`} role="alert" className="mt-1 text-[12.5px] text-danger-text">
                {errors[index]}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        className="mt-3"
        leftIcon={<Plus className="size-4" />}
        disabled={bands.length >= MOST_BANDS}
        onClick={() => onChange([...bands, { upToKm: "", day: "", fast: "" }])}
      >
        Add a distance
      </Button>
    </div>
  );
}

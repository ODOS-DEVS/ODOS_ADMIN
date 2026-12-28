import clsx from "clsx";
import { BookOpenCheck, HelpCircle, Lightbulb, Megaphone, PlayCircle, Sparkles, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { ResourceKind } from "@/types/resources";
import { KIND_CONFIG, KIND_ORDER } from "@/utils/resources/resourceMeta";

export const KIND_ICONS: Record<ResourceKind, LucideIcon> = {
  video: PlayCircle,
  guide: BookOpenCheck,
  spotlight: Sparkles,
  tip: Lightbulb,
  update: Megaphone,
  faq: HelpCircle,
  story: Users,
};

/** The first step of a new resource: what kind of thing is it? The editor then shows only that kind's fields. */
export function KindPicker({
  value,
  onPick,
}: {
  value?: ResourceKind | null;
  onPick: (kind: ResourceKind) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="Resource type">
      {KIND_ORDER.map((kind) => {
        const config = KIND_CONFIG[kind];
        const Icon = KIND_ICONS[kind];
        const selected = value === kind;
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onPick(kind)}
            className={clsx(
              "flex items-start gap-3 rounded-card border bg-surface p-4 text-left transition-colors",
              "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25",
              selected ? "border-ink ring-1 ring-ink" : "border-line hover:border-lineStrong hover:bg-surfaceMuted",
            )}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-navSelected text-ink">
              <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[15px] font-semibold text-ink">{config.label}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-textMuted">{config.description}</span>
              <span className="mt-1.5 block text-[12px] text-textSubtle">Listed under “{config.publicLabel}”</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

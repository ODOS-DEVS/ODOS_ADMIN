import clsx from "clsx";
import { Lightbulb, PlayCircle } from "lucide-react";
import { Fragment } from "react";

import type { ResourceBlock } from "@/types/resources";
import { parseInline } from "@/utils/resources/inlineText";
import { parseVideoUrl } from "@/utils/resources/videoSource";

/**
 * How a resource reads on the public site, close enough to judge it from the
 * admin: inline formatting, every block type, the player. Everything is React
 * elements — no HTML from a resource is ever injected.
 */

export function InlineText({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((token, index) => {
        switch (token.type) {
          case "bold":
            return <strong key={index} className="font-semibold text-ink">{token.text}</strong>;
          case "italic":
            return <em key={index}>{token.text}</em>;
          case "link":
            return (
              <a
                key={index}
                href={token.href}
                target="_blank"
                rel="noreferrer noopener"
                className="font-medium text-accent underline underline-offset-2"
                title={token.href}
              >
                {token.text}
              </a>
            );
          default:
            return <Fragment key={index}>{token.text}</Fragment>;
        }
      })}
    </>
  );
}

export function ResourceBlocks({ blocks }: { blocks: ResourceBlock[] }) {
  if (blocks.length === 0) {
    return <p className="text-[14px] text-textMuted">No content yet.</p>;
  }
  return (
    <div className="space-y-5 text-[15px] leading-7 text-ink2">
      {blocks.map((block, index) => {
        switch (block.type) {
          case "paragraph":
            return (
              <p key={index} className="whitespace-pre-line">
                <InlineText text={block.text} />
              </p>
            );
          case "heading":
            return (
              <h2 key={index} className="pt-2 font-display text-xl font-semibold leading-7 text-ink">
                {block.text}
              </h2>
            );
          case "tip":
            return (
              <div key={index} className="flex gap-3 rounded-card border border-warning/30 bg-warning-soft px-4 py-3">
                <Lightbulb className="mt-1 size-4 shrink-0 text-warning-text" aria-hidden />
                <p className="text-[14.5px] text-ink">
                  <span className="font-semibold">Tip: </span>
                  <InlineText text={block.text} />
                </p>
              </div>
            );
          case "image":
            return (
              <figure key={index} className="space-y-2">
                {block.url ? (
                  <img src={block.url} alt={block.caption ?? ""} className="w-full rounded-card border border-line object-cover" />
                ) : (
                  <div className="flex aspect-[16/9] items-center justify-center rounded-card border border-dashed border-line text-sm text-textMuted">
                    Image not added yet
                  </div>
                )}
                {block.caption ? <figcaption className="text-[13px] text-textMuted">{block.caption}</figcaption> : null}
              </figure>
            );
          case "list":
            return (
              <ul key={index} className="list-disc space-y-1.5 pl-6 marker:text-textSubtle">
                {block.items.filter((entry) => entry.trim()).map((entry, itemIndex) => (
                  <li key={itemIndex}>
                    <InlineText text={entry} />
                  </li>
                ))}
              </ul>
            );
          case "steps":
            return (
              <ol key={index} className="space-y-4">
                {block.items.map((step, stepIndex) => (
                  <li key={stepIndex} className="flex gap-4">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-white">
                      {stepIndex + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="font-semibold text-ink">{step.title || "Untitled step"}</p>
                      {step.text ? (
                        <p className="whitespace-pre-line">
                          <InlineText text={step.text} />
                        </p>
                      ) : null}
                      {step.imageUrl ? (
                        <img src={step.imageUrl} alt="" className="max-h-80 rounded-card border border-line object-contain" />
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            );
          case "qa":
            return (
              <div key={index} className="divide-y divide-lineSoft rounded-card border border-line">
                {block.items.map((entry, itemIndex) => (
                  <details key={itemIndex} className="group px-4 py-3" open={itemIndex === 0}>
                    <summary className="cursor-pointer list-none font-semibold text-ink marker:hidden">
                      {entry.q || "Untitled question"}
                    </summary>
                    <p className="mt-2 whitespace-pre-line">
                      <InlineText text={entry.a} />
                    </p>
                  </details>
                ))}
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

/**
 * The player as the site will show it: an iframe for YouTube/Vimeo (using the
 * privacy-friendly embed host), a native player for files and Cloudinary.
 */
export function ResourcePlayer({
  embedUrl,
  videoUrl,
  thumbnailUrl,
  title,
  className,
}: {
  embedUrl?: string | null;
  videoUrl?: string | null;
  thumbnailUrl?: string | null;
  title: string;
  className?: string;
}) {
  let iframeSrc = embedUrl ?? null;
  let fileSrc: string | null = null;
  if (!iframeSrc && videoUrl) {
    const parsed = parseVideoUrl(videoUrl);
    if (parsed.ok) {
      iframeSrc = parsed.embedUrl;
      fileSrc = parsed.directUrl;
    }
  }

  return (
    <div className={clsx("relative aspect-video w-full overflow-hidden rounded-card bg-ink", className)}>
      {iframeSrc ? (
        <iframe
          src={iframeSrc}
          title={title || "Video"}
          className="absolute inset-0 size-full"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        />
      ) : fileSrc ? (
        <video src={fileSrc} poster={thumbnailUrl ?? undefined} controls preload="metadata" className="absolute inset-0 size-full bg-ink" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/70">
          {thumbnailUrl ? <img src={thumbnailUrl} alt="" className="absolute inset-0 size-full object-cover opacity-40" /> : null}
          <PlayCircle className="relative size-10" aria-hidden />
          <p className="relative text-sm">No video yet</p>
        </div>
      )}
    </div>
  );
}

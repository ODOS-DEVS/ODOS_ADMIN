import type { VideoProvider } from "@/types/resources";

/**
 * What a pasted video link is, and how the editor can preview it.
 *
 * The server converts YouTube and Vimeo links to their privacy-friendly embed
 * URLs itself; this mirrors that only so the editor can show a live preview
 * and refuse a link that will not play before the admin saves.
 */
export type ParsedVideo =
  | { ok: true; provider: VideoProvider; embedUrl: string | null; directUrl: string | null; id: string | null }
  | { ok: false; reason: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.split("/")[1] ?? "";
    return YOUTUBE_ID.test(id) ? id : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") {
      const id = url.searchParams.get("v") ?? "";
      return YOUTUBE_ID.test(id) ? id : null;
    }
    const match = url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
    if (match && YOUTUBE_ID.test(match[1])) return match[1];
  }
  return null;
}

function vimeoId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, "");
  if (host === "vimeo.com") {
    const match = url.pathname.match(/^\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d{5,})/);
    return match ? match[1] : null;
  }
  if (host === "player.vimeo.com") {
    const match = url.pathname.match(/^\/video\/(\d{5,})/);
    return match ? match[1] : null;
  }
  return null;
}

export function parseVideoUrl(raw: string): ParsedVideo {
  const value = raw.trim();
  if (!value) return { ok: false, reason: "Paste a video link." };

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: "That is not a web address. It should start with https://" };
  }
  if (url.protocol !== "https:") {
    return { ok: false, reason: "Only secure (https://) video links can be used." };
  }

  const host = url.hostname.toLowerCase();
  if (/(^|\.)youtube(-nocookie)?\.com$|(^|\.)youtu\.be$/.test(host)) {
    const id = youtubeId(url);
    if (!id) return { ok: false, reason: "That YouTube link does not point at a single video." };
    return {
      ok: true,
      provider: "youtube",
      id,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      directUrl: null,
    };
  }
  if (/(^|\.)vimeo\.com$/.test(host)) {
    const id = vimeoId(url);
    if (!id) return { ok: false, reason: "That Vimeo link does not point at a single video." };
    return { ok: true, provider: "vimeo", id, embedUrl: `https://player.vimeo.com/video/${id}`, directUrl: null };
  }
  if (host === "res.cloudinary.com") {
    return { ok: true, provider: "cloudinary", id: null, embedUrl: null, directUrl: value };
  }
  if (/\.(mp4|webm|mov|m4v|m3u8)(\?|$)/i.test(url.pathname + url.search)) {
    return { ok: true, provider: "file", id: null, embedUrl: null, directUrl: value };
  }
  return {
    ok: false,
    reason: "Use a YouTube or Vimeo link, or a direct link to a video file (.mp4, .webm, .mov, .m3u8).",
  };
}

/** "3:07" from 187. */
export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "—";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
}

/** 187 from "3:07", "187" or "1:02:03"; null when it cannot be read. */
export function parseDuration(input: string): number | null {
  const value = input.trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value);
  const parts = value.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !/^\d+$/.test(part))) return null;
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
}

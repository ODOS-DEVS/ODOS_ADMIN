import clsx from "clsx";
import { useState } from "react";

type UserAvatarProps = {
  name: string;
  imageUrl?: string | null;
  size?: "sm" | "md";
  className?: string;
};

function initialsFromName(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/**
 * Whether a stored avatar URL is something a browser can actually fetch.
 *
 * Six of the eleven avatars on the dev database are device-local picker paths
 * — `file:///var/mobile/…` on iOS, `file:///data/user/0/com.paul.odos/…` on
 * Android — saved by the mobile app instead of an uploaded URL. The browser
 * refuses them ("Not allowed to load local resource") and every one logs a
 * console error on any page that lists users.
 *
 * The upload bug is the mobile app's to fix; this only stops the admin from
 * asking for images that can never load, and falls back to initials, which is
 * what the viewer wanted anyway.
 */
function isDisplayableAvatar(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  return /^(https?:|data:|\/)/i.test(trimmed);
}

export function UserAvatar({ name, imageUrl, size = "md", className }: UserAvatarProps) {
  const sizeClass = size === "sm" ? "size-9 text-xs" : "size-10 text-sm";
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (isDisplayableAvatar(imageUrl) && failedUrl !== imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={name}
        onError={() => setFailedUrl(imageUrl)}
        className={clsx("rounded-full object-cover", sizeClass, className)}
      />
    );
  }

  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-navSelected font-semibold text-ink2",
        sizeClass,
        className,
      )}
    >
      {initialsFromName(name || "?")}
    </span>
  );
}

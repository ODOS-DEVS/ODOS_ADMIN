import { useEffect, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** How many overlays currently hold the page scroll, so nested ones restore it correctly. */
let lockCount = 0;
let savedOverflow = "";

/**
 * While `active`: the page behind stops scrolling, and Tab / Shift+Tab cycle
 * inside `panelRef` instead of walking out into the page underneath.
 *
 * `when` narrows it to a media query (e.g. the notification panel is only a
 * full-screen sheet on phones).
 */
export function useOverlayLock(
  panelRef: RefObject<HTMLElement | null>,
  active: boolean,
  when?: string,
) {
  useEffect(() => {
    if (!active) return;
    if (when && typeof window !== "undefined" && !window.matchMedia(when).matches) return;

    if (lockCount === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    lockCount += 1;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement as HTMLElement | null;
      const inside = current ? panel.contains(current) : false;
      if (event.shiftKey && (current === first || current === panel || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (current === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) document.body.style.overflow = savedOverflow;
    };
  }, [active, panelRef, when]);
}
